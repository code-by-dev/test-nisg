const express = require("express");
const router = express.Router();
const ProjectCodeRequest = require("../models/ProjectCodeRequest");
const ProjectCode = require("../models/ProjectCode");
const multer = require("multer");
const { saveFileToMongo } = require("../config/multer");
const { protect } = require("../middleware/auth");
const { sendMail, sendMailAsUser } = require("../utils/mailer");

// Helper to send email as user, falling back to system SMTP
async function sendMailWithFallback(userId, mailOptions) {
  try {
    return await sendMailAsUser(userId, mailOptions);
  } catch (err) {
    console.warn(`[Mailer Fallback] Failed to send as user ${userId}, falling back to system SMTP. Error:`, err.message);
    return await sendMail(mailOptions);
  }
}


// Memory storage — files go to MongoDB, not disk
const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }  // 10MB
});

// ── Helper: get the next sequential 4-digit suffix (starts at 0101) ──
async function getNextRunningNumber() {
  // Fetch existing codes from both collections to avoid collisions
  const requests = await ProjectCodeRequest.find().lean();
  const approved = await ProjectCode.find().lean();

  const all = [...requests, ...approved];

  let maxNum = 100; // so first = 0101
  all.forEach(doc => {
    const code = doc.generatedCode || doc["Project Code"] || doc.projectCode || "";
    if (code && typeof code === 'string' && code.length >= 4) {
      const lastFour = parseInt(code.slice(-4), 10);
      if (!isNaN(lastFour) && lastFour > maxNum) maxNum = lastFour;
    }
  });

  return String(maxNum + 1).padStart(4, "0");
}

// ── Location abbreviation helper ──
function getBaseAbbr(baseLocation) {
  const map = { delhi: "DL", hyderabad: "HY", telangana: "TG" };
  const bl = (baseLocation || "").toLowerCase().trim();
  return map[bl] || (baseLocation || "").substring(0, 2).toUpperCase();
}

// ── POST /api/project-code-requests  (vertical admin submits a request)
router.post("/", protect, upload.single("workOrder"), async (req, res) => {
  try {
    const data = req.body || {};

    // Auto-populate from logged-in user
    data.submittedBy = req.user.employeeName;
    data.submittedByEmail = req.user.email;

    if (req.file) {
      const saved = await saveFileToMongo(req.file, {
        category: "work_order",
        relatedEntityType: "ProjectCodeRequest",
      });
      data.workOrderPath = `/api/files/view/${saved._id}`;
    }

    // Remove code generation on creation. It should only be generated upon approval.
    const doc = await ProjectCodeRequest.create(data);

    // Send email notification to Project Admin
    try {
      const submittedBy = doc.submittedBy || "A user";
      const submittedByEmail = doc.submittedByEmail || "";
      const projectName = doc.projectName || "N/A";
      const adminEmail = process.env.PROJECT_ADMIN_EMAIL || "admin@example.com"; // Fallback if env not set

      const requestEmailHtml = `
      <div style="font-family: Arial, sans-serif; font-size: 14px; line-height: 1.5; color: #333333; max-width: 800px; margin: 0 auto;">
        <p>Dear Sir,</p>
        <p>I am forwarding herewith the required information regarding the creation of new project code. Kindly go through the details provided and initiate the necessary action at your end for creating the same.</p>
        
        <table style="width: 100%; border-collapse: collapse; margin: 20px 0; font-size: 12px; font-family: Arial, sans-serif;">
          <thead>
            <tr style="background-color: #f1b513; color: #000000; text-align: center; font-weight: bold;">
              <th style="border: 1px solid #999; padding: 10px; width: 4%;">SN</th>
              <th style="border: 1px solid #999; padding: 10px;">Ministry / State</th>
              <th style="border: 1px solid #999; padding: 10px;">Client</th>
              <th style="border: 1px solid #999; padding: 10px;">Project Name</th>
              <th style="border: 1px solid #999; padding: 10px;">Base Location</th>
              <th style="border: 1px solid #999; padding: 10px;">Country</th>
              <th style="border: 1px solid #999; padding: 10px;">Billing State</th>
              <th style="border: 1px solid #999; padding: 10px;">Start Year</th>
              <th style="border: 1px solid #999; padding: 10px;">BU Code</th>
              <th style="border: 1px solid #999; padding: 10px;">Account Manager</th>
              <th style="border: 1px solid #999; padding: 10px;">Reporting Manager</th>
              <th style="border: 1px solid #999; padding: 10px;">Project Code</th>
            </tr>
          </thead>
          <tbody>
            <tr style="text-align: center; background-color: #ffffff;">
              <td style="border: 1px solid #999; padding: 8px;">1</td>
              <td style="border: 1px solid #999; padding: 8px; text-align: left;">${doc.ministryState || ""}</td>
              <td style="border: 1px solid #999; padding: 8px; text-align: left;">${doc.client || ""}</td>
              <td style="border: 1px solid #999; padding: 8px;"><b>${doc.projectName || ""}</b></td>
              <td style="border: 1px solid #999; padding: 8px;">${doc.baseLocation || ""}</td>
              <td style="border: 1px solid #999; padding: 8px;">${doc.country || ""}</td>
              <td style="border: 1px solid #999; padding: 8px;">${doc.billingState || ""}</td>
              <td style="border: 1px solid #999; padding: 8px;">${doc.startYear || ""}</td>
              <td style="border: 1px solid #999; padding: 8px;">${doc.buCode || ""}</td>
              <td style="border: 1px solid #999; padding: 8px; text-align: left;">${doc.accountManager || ""}</td>
              <td style="border: 1px solid #999; padding: 8px; text-align: left;">${doc.reportingManager || ""}</td>
              <td style="border: 1px solid #999; padding: 8px; font-style: italic; color: #888888;">Pending Approval</td>
            </tr>
          </tbody>
        </table>

        <p>Please log in to the <a href="https://saral.nisg.org" style="color: #006db7; text-decoration: underline;">Saral Portal</a> to review and approve or reject this request.</p>
        <hr style="border: 0; border-top: 1px solid #eeeeee; margin: 20px 0;">
        <p style="color: #888888; font-size: 11px;">This is an automated notification from Saral Portal.</p>
      </div>
      `;

      await sendMailWithFallback(req.user._id, {
        to: adminEmail,
        subject: `New Project Code Request: ${projectName} from ${submittedBy}`,
        html: requestEmailHtml,
        text: `New project code request from ${submittedBy} (${submittedByEmail}) for project "${projectName}". Please log in to Saral Portal to review.`
      });
      console.log(`[projectCodeRequest] Notification sent to ${adminEmail}`);
    } catch (mailErr) {
      console.error("[projectCodeRequest] Failed to send notification email:", mailErr.message);
    }

    res.json({ success: true, request: doc });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── GET /api/project-code-requests  (Project Admin / HR Admin see all; normal users see own)
router.get("/", protect, async (req, res) => {
  try {
    const filter = {};
    if (req.query.status) filter.status = req.query.status;

    const currentRole = (req.userRole || "").trim().toLowerCase();

    // HR User & HR: completely denied access to pending requests
    if (currentRole === "hr user" || currentRole === "hr") {
      return res.status(403).json({ success: false, message: "Forbidden: HR User does not have access to pending requests" });
    }

    // Role-based visibility: only Project Admin and HR Admin see ALL requests
    const fullAccessRoles = ["hr admin", "project admin", "admin", "system admin"];
    const isFullAccess = fullAccessRoles.includes(currentRole);

    if (!isFullAccess) {
      // Normal users (Vertical Admin, Vertical Head, others): only their own submissions
      filter.submittedByEmail = { $regex: new RegExp(`^${req.user.email}$`, "i") };
    }

    const list = await ProjectCodeRequest.find(filter).sort({ createdAt: -1 });
    res.json({ success: true, requests: list });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── GET /api/project-code-requests/:id  (view one)
router.get("/:id", protect, async (req, res) => {
  try {
    const currentRole = (req.userRole || "").trim().toLowerCase();

    // HR User: completely denied
    if (currentRole === "hr user" || currentRole === "hr") {
      return res.status(403).json({ success: false, message: "Forbidden: HR User does not have access to pending requests" });
    }

    const doc = await ProjectCodeRequest.findById(req.params.id);
    if (!doc) return res.status(404).json({ success: false, message: "Not found" });

    // Security: Project Admin and HR Admin can view all; others only their own
    const fullAccessRoles = ["hr admin", "project admin", "admin", "system admin"];
    const isFullAccess = fullAccessRoles.includes(currentRole);

    if (!isFullAccess) {
      if (!doc.submittedByEmail || doc.submittedByEmail.toLowerCase() !== req.user.email.toLowerCase()) {
        return res.status(403).json({ success: false, message: "Forbidden: You do not have access to this request" });
      }
    }

    res.json({ success: true, request: doc });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── PATCH /api/project-code-requests/:id/approve
router.patch("/:id/approve", protect, async (req, res) => {
  try {
    // Restrict to admin roles
    const currentRole = (req.userRole || "").trim().toLowerCase();
    const adminRoles = ["hr admin", "hr user", "hr", "project admin", "admin", "system admin"];
    if (!adminRoles.includes(currentRole)) {
      return res.status(403).json({ success: false, message: "Forbidden: Only admins can approve requests" });
    }

    const doc = await ProjectCodeRequest.findById(req.params.id);
    if (!doc) return res.status(404).json({ success: false, message: "Not found" });

    // Duplicate guard — skip only if forceSave passed
    if (!req.body || (req.body.forceSave !== true && req.body.forceSave !== 'true')) {
      const dupQuery = { $and: [
        { $or: [{ client: { $regex: `^${(doc.client || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' } }, { 'Client Name': { $regex: `^${(doc.client || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' } }] },
        { $or: [{ projectName: { $regex: `^${(doc.projectName || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' } }, { 'Project Name': { $regex: `^${(doc.projectName || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' } }] }
      ]};
      const existing = await ProjectCode.findOne(dupQuery);
      if (existing) {
        return res.status(409).json({
          success: false,
          error: 'duplicate',
          matchingCode: existing.generatedCode || existing['Project Code'] || '',
          message: 'A project with the same client and project name already exists.'
        });
      }
    }

    // Generate project code on approval if not already set
    if (!doc.generatedCode) {
      const baseLocation = getBaseAbbr(doc.baseLocation);
      const country = (doc.country || "IN").substring(0, 2).toUpperCase();
      const billingState = doc.billingState || "";
      const year = doc.startYear ? String(doc.startYear).substring(2, 4) : "";
      const bucode = (doc.buCode || "").substring(0, 4).toUpperCase();
      const runningNumber = await getNextRunningNumber(); // sequential from 0101
      doc.generatedCode = `${baseLocation}${country}${billingState}${year}${bucode}${runningNumber}`;
    }

    // Allow override from request body if explicitly passed
    if (req.body && req.body.generatedCode) {
      doc.generatedCode = req.body.generatedCode;
    }

    // Move to ProjectCode table
    const approvedCodeDoc = await ProjectCode.create({
      ministryState: doc.ministryState,
      client: doc.client,
      projectName: doc.projectName,
      projectShortForm: doc.projectShortForm,
      baseLocation: doc.baseLocation,
      country: doc.country,
      billingState: doc.billingState,
      startYear: doc.startYear,
      buCode: doc.buCode,
      accountManager: doc.accountManager,
      reportingManager: doc.reportingManager,
      generatedCode: doc.generatedCode,
      submittedBy: doc.submittedBy,
      submittedByEmail: doc.submittedByEmail,
      workOrderPath: doc.workOrderPath
    });

    // Remove from the requests table since it's now approved
    await ProjectCodeRequest.findByIdAndDelete(req.params.id);

    // Send approval email to both the requester and the approving admin
    try {
      const recipients = [...new Set([
        approvedCodeDoc.submittedByEmail,
        req.user.email
      ].filter(Boolean))];

      const projectName = approvedCodeDoc.projectName || "N/A";
      const generatedCode = approvedCodeDoc.generatedCode || "N/A";
      const submittedBy = approvedCodeDoc.submittedBy || "N/A";

      const approvalEmailHtml = `
      <div style="font-family: Arial, sans-serif; font-size: 14px; line-height: 1.5; color: #333333; max-width: 800px; margin: 0 auto;">
        <p>Dear Sir/Madam,</p>
        <p>The project code creation request has been <strong>approved</strong>. The generated project code and details are provided below:</p>
        
        <table style="width: 100%; border-collapse: collapse; margin: 20px 0; font-size: 12px; font-family: Arial, sans-serif;">
          <thead>
            <tr style="background-color: #f1b513; color: #000000; text-align: center; font-weight: bold;">
              <th style="border: 1px solid #999; padding: 10px; width: 4%;">SN</th>
              <th style="border: 1px solid #999; padding: 10px;">Ministry / State</th>
              <th style="border: 1px solid #999; padding: 10px;">Client</th>
              <th style="border: 1px solid #999; padding: 10px;">Project Name</th>
              <th style="border: 1px solid #999; padding: 10px;">Base Location</th>
              <th style="border: 1px solid #999; padding: 10px;">Country</th>
              <th style="border: 1px solid #999; padding: 10px;">Billing State</th>
              <th style="border: 1px solid #999; padding: 10px;">Start Year</th>
              <th style="border: 1px solid #999; padding: 10px;">BU Code</th>
              <th style="border: 1px solid #999; padding: 10px;">Account Manager</th>
              <th style="border: 1px solid #999; padding: 10px;">Reporting Manager</th>
              <th style="border: 1px solid #999; padding: 10px;">Project Code</th>
            </tr>
          </thead>
          <tbody>
            <tr style="text-align: center; background-color: #ffffff;">
              <td style="border: 1px solid #999; padding: 8px;">1</td>
              <td style="border: 1px solid #999; padding: 8px; text-align: left;">${approvedCodeDoc.ministryState || ""}</td>
              <td style="border: 1px solid #999; padding: 8px; text-align: left;">${approvedCodeDoc.client || ""}</td>
              <td style="border: 1px solid #999; padding: 8px;"><b>${approvedCodeDoc.projectName || ""}</b></td>
              <td style="border: 1px solid #999; padding: 8px;">${approvedCodeDoc.baseLocation || ""}</td>
              <td style="border: 1px solid #999; padding: 8px;">${approvedCodeDoc.country || ""}</td>
              <td style="border: 1px solid #999; padding: 8px;">${approvedCodeDoc.billingState || ""}</td>
              <td style="border: 1px solid #999; padding: 8px;">${approvedCodeDoc.startYear || ""}</td>
              <td style="border: 1px solid #999; padding: 8px;">${approvedCodeDoc.buCode || ""}</td>
              <td style="border: 1px solid #999; padding: 8px; text-align: left;">${approvedCodeDoc.accountManager || ""}</td>
              <td style="border: 1px solid #999; padding: 8px; text-align: left;">${approvedCodeDoc.reportingManager || ""}</td>
              <td style="border: 1px solid #999; padding: 8px; font-weight: bold; color: #006db7;">${generatedCode}</td>
            </tr>
          </tbody>
        </table>

        <p>Approved by: <strong>${req.user.employeeName || req.user.email}</strong></p>
        <p>Requested by: <strong>${submittedBy} (${approvedCodeDoc.submittedByEmail || ""})</strong></p>
        <p>You can view this project code on the <a href="https://saral.nisg.org" style="color: #006db7; text-decoration: underline;">Saral Portal</a>.</p>
        <hr style="border: 0; border-top: 1px solid #eeeeee; margin: 20px 0;">
        <p style="color: #888888; font-size: 11px;">This is an automated notification from Saral Portal.</p>
      </div>
      `;

      for (const recipient of recipients) {
        try {
          await sendMailWithFallback(req.user._id, {
            to: recipient,
            cc: process.env.PROJECT_ADMIN_EMAIL,
            subject: `Project Code Approved: ${projectName} [${generatedCode}]`,
            html: approvalEmailHtml,
            text: `Project code request for "${projectName}" has been approved. Generated Code: ${generatedCode}. Requested by: ${submittedBy}. Approved by: ${req.user.employeeName || req.user.email}.`
          });
          console.log(`[projectCodeRequest] Approval email sent to ${recipient} (CC: ${process.env.PROJECT_ADMIN_EMAIL})`);
        } catch (mailErr) {
          console.error(`[projectCodeRequest] Failed to send approval email to ${recipient}:`, mailErr.message);
        }
      }
    } catch (mailErr) {
      console.error("[projectCodeRequest] Failed to send approval notification:", mailErr.message);
    }

    res.json({ success: true, request: approvedCodeDoc });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── PATCH /api/project-code-requests/:id/reject
router.patch("/:id/reject", protect, async (req, res) => {
  try {
    const currentRole = (req.userRole || "").trim().toLowerCase();

    // Restrict to Project Admin and HR Admin only
    const adminRoles = ["hr admin", "project admin", "admin", "system admin"];
    if (!adminRoles.includes(currentRole)) {
      return res.status(403).json({ success: false, message: "Forbidden: Only Project Admin or HR Admin can reject requests" });
    }

    const doc = await ProjectCodeRequest.findById(req.params.id);
    if (!doc) return res.status(404).json({ success: false, message: "Not found" });

    doc.status = "rejected";
    doc.rejectionReason = req.body.reason || "";
    await doc.save();

    // Send rejection email to both the requester and the rejecting admin
    try {
      const recipients = [...new Set([
        doc.submittedByEmail,
        req.user.email
      ].filter(Boolean))];

      const projectName = doc.projectName || "N/A";
      const submittedBy = doc.submittedBy || "N/A";
      const reason = doc.rejectionReason || "No reason provided";

      const emailHtml = `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;">
        <h2 style="color:#dc3545;">❌ Project Code Request Rejected</h2>
        <p>The following project code request has been <strong>rejected</strong>.</p>
        <table style="width:100%;border-collapse:collapse;margin:16px 0;">
          <tr>
            <td style="padding:8px;background:#f5f5f5;font-weight:bold;width:40%;">Project Name</td>
            <td style="padding:8px;">${projectName}</td>
          </tr>
          <tr>
            <td style="padding:8px;background:#f5f5f5;font-weight:bold;">Client</td>
            <td style="padding:8px;">${doc.client || "N/A"}</td>
          </tr>
          <tr>
            <td style="padding:8px;background:#f5f5f5;font-weight:bold;">Requested By</td>
            <td style="padding:8px;">${submittedBy} (${doc.submittedByEmail || ""})</td>
          </tr>
          <tr>
            <td style="padding:8px;background:#f5f5f5;font-weight:bold;">Rejected By</td>
            <td style="padding:8px;">${req.user.employeeName || req.user.email}</td>
          </tr>
          <tr>
            <td style="padding:8px;background:#f5f5f5;font-weight:bold;">Reason</td>
            <td style="padding:8px;color:#dc3545;">${reason}</td>
          </tr>
        </table>
        <p>You can update and resubmit the request on the <a href="https://saral.nisg.org">Saral Portal</a>.</p>
        <p style="color:#888;font-size:12px;">This is an automated notification from Saral Portal.</p>
      </div>
      `;

      for (const recipient of recipients) {
        try {
          await sendMailWithFallback(req.user._id, {
            to: recipient,
            subject: `Project Code Request Rejected: ${projectName}`,
            html: emailHtml,
            text: `Project code request for "${projectName}" has been rejected. Reason: ${reason}. Requested by: ${submittedBy}. Rejected by: ${req.user.employeeName || req.user.email}.`
          });
          console.log(`[projectCodeRequest] Rejection email sent to ${recipient}`);
        } catch (mailErr) {
          console.error(`[projectCodeRequest] Failed to send rejection email to ${recipient}:`, mailErr.message);
        }
      }
    } catch (mailErr) {
      console.error("[projectCodeRequest] Failed to send rejection notification:", mailErr.message);
    }

    res.json({ success: true, request: doc });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── PATCH /api/project-code-requests/:id  (update and resubmit)
router.patch("/:id", protect, upload.single("workOrder"), async (req, res) => {
  try {
    const currentRole = (req.userRole || "").trim().toLowerCase();

    // HR User: denied
    if (currentRole === "hr user" || currentRole === "hr") {
      return res.status(403).json({ success: false, message: "Forbidden: HR User cannot update requests" });
    }

    const doc = await ProjectCodeRequest.findById(req.params.id);
    if (!doc) return res.status(404).json({ success: false, message: "Request not found" });

    // Security: Project Admin and HR Admin can edit any; others only their own
    const fullAccessRoles = ["hr admin", "project admin", "admin", "system admin"];
    const isFullAccess = fullAccessRoles.includes(currentRole);

    if (!isFullAccess) {
      if (!doc.submittedByEmail || doc.submittedByEmail.toLowerCase() !== req.user.email.toLowerCase()) {
        return res.status(403).json({ success: false, message: "Forbidden: You cannot update this request" });
      }
    }

    const { _id, ...updateData } = req.body;

    if (req.file) {
      const saved = await saveFileToMongo(req.file, {
        category: "work_order",
        relatedEntityType: "ProjectCodeRequest",
      });
      updateData.workOrderPath = `/api/files/view/${saved._id}`;
    }

    const updatedDoc = await ProjectCodeRequest.findByIdAndUpdate(
      req.params.id,
      { ...updateData, status: "pending" },
      { new: true, runValidators: true }
    );
    res.json({ success: true, request: updatedDoc });
  } catch (err) {
    console.error("Update error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── DELETE /api/project-code-requests/:id/reject-duplicate
// Marks the request as rejected (duplicate found) and emails the requester.
router.delete("/:id/reject-duplicate", protect, async (req, res) => {
  try {
    const doc = await ProjectCodeRequest.findById(req.params.id);
    if (!doc) return res.status(404).json({ success: false, message: "Not found" });

    const matchingCode = (req.body && req.body.matchingCode) ? req.body.matchingCode : "N/A";
    const rejectionRemark = `A project code already exists with the same Client Name and Project Name. Existing Code: ${matchingCode}`;

    // Update status to rejected with remark
    doc.status = "rejected";
    doc.rejectionReason = rejectionRemark;
    await doc.save();

    // Send email to the requester
    const toEmail = doc.submittedByEmail;
    const recipientName = doc.submittedBy || toEmail || "Team";
    const projectName = doc.projectName || "N/A";
    const clientName = doc.client || "N/A";

    if (toEmail) {
      try {
        const emailHtml = `
        <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;">
          <h2 style="color:#b91c1c;">⚠️ Project Code Request – Duplicate Found</h2>
          <p>Dear ${recipientName},</p>
          <p>Your request for a new project code has been reviewed.</p>
          <p>A project code already exists with the same <strong>Client Name</strong> and <strong>Project Name</strong>:</p>
          <table style="width:100%;border-collapse:collapse;margin:16px 0;">
            <tr>
              <td style="padding:8px;background:#f5f5f5;font-weight:bold;width:40%;">Client Name</td>
              <td style="padding:8px;">${clientName}</td>
            </tr>
            <tr>
              <td style="padding:8px;background:#f5f5f5;font-weight:bold;">Project Name</td>
              <td style="padding:8px;">${projectName}</td>
            </tr>
            <tr>
              <td style="padding:8px;background:#f5f5f5;font-weight:bold;">Existing Code</td>
              <td style="padding:8px;font-weight:bold;color:#1e40af;">${matchingCode}</td>
            </tr>
          </table>
          <p>As a result, your new code request has been <strong>discarded</strong>.</p>
          <p>Please use the existing project code mentioned above.</p>
          <p>If you have any questions, please contact the Project Admin.</p>
          <br/>
          <p>Regards,<br/><strong>NISG – Saral Platform</strong></p>
          <p style="color:#888;font-size:12px;">This is an automated notification from Saral Portal.</p>
        </div>
        `;

        await sendMailWithFallback(req.user._id, {
          to: toEmail,
          subject: `Project Code Request – Duplicate Found`,
          html: emailHtml,
          text: `Dear ${recipientName},\n\nYour request for a new project code has been reviewed.\n\nA project code already exists with the same Client Name and Project Name:\n  Client Name  : ${clientName}\n  Project Name : ${projectName}\n  Existing Code: ${matchingCode}\n\nAs a result, your new code request has been discarded. Please use the existing project code mentioned above.\n\nIf you have any questions, please contact the Project Admin.\n\nRegards,\nNISG – Saral Platform`
        });
        console.log(`[reject-duplicate] Email sent to ${toEmail}`);
      } catch (mailErr) {
        console.error(`[reject-duplicate] Failed to send email to ${toEmail}:`, mailErr.message);
      }
    }

    res.json({ success: true, message: "Request marked as rejected (duplicate)." });
  } catch (err) {
    console.error("[reject-duplicate] Error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── DELETE /api/project-code-requests/:id
router.delete("/:id", protect, async (req, res) => {
  try {
    const currentRole = (req.userRole || "").trim().toLowerCase();

    // HR User: denied
    if (currentRole === "hr user" || currentRole === "hr") {
      return res.status(403).json({ success: false, message: "Forbidden: HR User cannot delete requests" });
    }

    const doc = await ProjectCodeRequest.findById(req.params.id);
    if (!doc) return res.status(404).json({ success: false, message: "Not found" });

    // Security: Project Admin and HR Admin can delete any; others only their own
    const fullAccessRoles = ["hr admin", "project admin", "admin", "system admin"];
    const isFullAccess = fullAccessRoles.includes(currentRole);

    if (!isFullAccess) {
      if (!doc.submittedByEmail || doc.submittedByEmail.toLowerCase() !== req.user.email.toLowerCase()) {
        return res.status(403).json({ success: false, message: "Forbidden: You cannot delete this request" });
      }
    }

    await ProjectCodeRequest.findByIdAndDelete(req.params.id);
    res.json({ success: true, message: "Deleted successfully" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
