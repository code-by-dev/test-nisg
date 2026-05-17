const express = require("express");
const router = express.Router();
const ProjectCodeRequest = require("../models/ProjectCodeRequest");
const ProjectCode = require("../models/ProjectCode");
const multer = require("multer");
const { saveFileToMongo } = require("../config/multer");
const { protect } = require("../middleware/auth");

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

    // Send email notification using the user's connected Outlook account
    try {
      const { sendMailAsUser } = require("../utils/mailer");

      const submittedBy = data.submittedBy || "A user";
      const submittedByEmail = data.submittedByEmail || "";
      const projectName = data.projectName || "N/A";
      const clientName = data.client || "N/A";
      const adminEmail = process.env.PROJECT_ADMIN_EMAIL || "admin@example.com"; // Fallback for testing if env not set

      await sendMailAsUser(req.user._id, {
        to: adminEmail,
        subject: `New Project Code Request from ${submittedBy}`,
        html: `
        <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;">
          <h2 style="color:#1a2e5a;">New Project Code Request</h2>
          <p>Hi,</p>
          <p>You have received a new project code creation request.</p>
          <table style="width:100%;border-collapse:collapse;margin:16px 0;">
            <tr>
              <td style="padding:8px;background:#f5f5f5;font-weight:bold;width:40%;">Requested By</td>
              <td style="padding:8px;">${submittedBy} (${submittedByEmail})</td>
            </tr>
            <tr>
              <td style="padding:8px;background:#f5f5f5;font-weight:bold;">Project Name</td>
              <td style="padding:8px;">${projectName}</td>
            </tr>
            <tr>
              <td style="padding:8px;background:#f5f5f5;font-weight:bold;">Client Name</td>
              <td style="padding:8px;">${clientName}</td>
            </tr>
          </table>
          <p>Please log in to the <a href="https://saral.nisg.org">Saral Portal</a> to review and approve or reject this request.</p>
          <p style="color:#888;font-size:12px;">This is an automated notification from Saral Portal.</p>
        </div>
      `,
        text: `New project code request from ${submittedBy} (${submittedByEmail}). Project: ${projectName}, Client: ${clientName}. Please log in to Saral Portal to review.`
      });
      console.log(`[projectCodeRequest] Notification sent to ${adminEmail} via user's Outlook`);
    } catch (mailErr) {
      console.error("[projectCodeRequest] Failed to send notification via user Outlook:", mailErr.message);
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
    const adminRoles = ["HR Admin", "HR User", "HR", "Project Admin", "Admin", "System Admin"];
    if (!adminRoles.includes(req.userRole)) {
      return res.status(403).json({ success: false, message: "Forbidden: Only admins can approve requests" });
    }

    const doc = await ProjectCodeRequest.findById(req.params.id);
    if (!doc) return res.status(404).json({ success: false, message: "Not found" });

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
