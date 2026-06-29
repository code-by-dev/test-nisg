const mongoose = require("mongoose");
const crypto = require("crypto");
const path = require("path");
const fs = require("fs");
const JobVacancy = require("../models/JobVacancy");
const JobApplication = require("../models/JobApplication");
const Project = require("../models/Project");
const MongoFile = require("../models/MongoFile");
const { saveFileToMongo } = require("../config/multer");
const { openDownloadStream } = require("../utils/gridfsUtils");
const { sendMailAsUser, sendMail } = require('../utils/mailer');
const bcrypt = require("bcryptjs");
const User = require("../models/User");

// ─── Word-count guard ────────────────────────────────────────────────────────────
function wordCount(str) {
  return str ? str.trim().split(/\s+/).filter(Boolean).length : 0;
}

const JOB_TEXT_FIELDS = ['jobDescription', 'qualifications', 'experience'];

function checkJobWordLimits(body) {
  for (const field of JOB_TEXT_FIELDS) {
    if (body[field] && wordCount(body[field]) > 2000) {
      return `${field} exceeds 2000 word limit.`;
    }
  }
  return null;
}

// ─── POST VACANCY ──────────────────────────────────────────────────────────────
const postVacancy = async (req, res) => {
  try {
    const { projectName, projectCode, hrSpoc, designations, jobDescription, qualifications, location, experience } = req.body;

    if (!projectName || !designations || designations.length === 0) {
      return res.status(400).json({ success: false, message: "Project name and Designation is required" });
    }

    const wordErr = checkJobWordLimits(req.body);
    if (wordErr) return res.status(400).json({ success: false, message: wordErr });

    const uniqueLink = crypto.randomBytes(12).toString("hex");

    const vacancy = await JobVacancy.create({
      projectName,
      projectCode: projectCode || "",
      hrSpoc: hrSpoc || "",
      postedBy: req.user._id,
      postedByName: req.user.fullName || req.user.name || "",
      designations: Array.isArray(designations) ? designations : [designations],
      jobDescription: jobDescription || "",
      qualifications: qualifications || "",
      location: location || "",
      experience: experience || "",
      uniqueLink,
      isEnabled: true,
    });

    const publicPath = `/job-description.html?token=${vacancy.uniqueLink}`;
    const postedDesignations = Array.isArray(designations) ? designations : [designations];
    const query = projectCode ? { projectCode } : (projectName ? { projectName } : null);

    if (query) {
      const existingProject = await Project.findOne(query);
      if (existingProject) {
        let linksMap = {};
        try { linksMap = JSON.parse(existingProject.jobPostLink || "{}"); } catch (e) { linksMap = {}; }
        postedDesignations.forEach(d => { linksMap[d] = publicPath; });
        await Project.findOneAndUpdate(query, { jobPostLink: JSON.stringify(linksMap) });
      }
    }

    res.json({
      success: true,
      message: "Job successfully posted to website!",
      vacancy: {
        _id: vacancy._id,
        uniqueLink: vacancy.uniqueLink,
        publicUrl: publicPath,
      },
    });
  } catch (err) {
    console.error("postVacancy error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─── LIST VACANCIES (for HR dashboard) ─────────────────────────────────────────
const listVacancies = async (req, res) => {
  try {
    const user = req.user;
    const userName = user.fullName || user.name || "";
    const userEmail = (user.email || "").toLowerCase();

    const query = {
      $or: [
        { postedBy: user._id },
        { hrSpoc: { $regex: new RegExp(userName, "i") } },
        { hrSpoc: { $regex: new RegExp(userEmail, "i") } },
      ],
    };

    const vacancies = await JobVacancy.find(query).sort({ createdAt: -1 });
    res.json({ success: true, vacancies });
  } catch (err) {
    console.error("listVacancies error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─── PUBLIC: GET VACANCY BY TOKEN ──────────────────────────────────────────────
const getVacancyByToken = async (req, res) => {
  try {
    const { token } = req.params;
    const vacancy = await JobVacancy.findOne({ uniqueLink: token });

    if (!vacancy) {
      return res.status(404).json({ success: false, message: "Job not found" });
    }
    if (!vacancy.isEnabled) {
      return res.status(403).json({ success: false, message: "This vacancy is currently closed" });
    }

    res.json({ success: true, vacancy });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─── PUBLIC: LIST ALL ACTIVE VACANCIES ─────────────────────────────────────────
const listPublicVacancies = async (req, res) => {
  try {
    const vacancies = await JobVacancy.find({ isEnabled: true })
      .select("projectName projectCode designations location experience createdAt uniqueLink")
      .sort({ createdAt: -1 });

    res.json({ success: true, vacancies });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─── TOGGLE VACANCY ─────────────────────────────────────────────────────────────
const toggleVacancy = async (req, res) => {
  try {
    const { id } = req.params;
    const vacancy = await JobVacancy.findById(id);

    if (!vacancy) {
      return res.status(404).json({ success: false, message: "Vacancy not found" });
    }

    const user = req.user;
    const userName = user.fullName || user.name || "";
    const isOwner = vacancy.postedBy?.toString() === user._id.toString();
    const isHrSpoc = (vacancy.hrSpoc || "").toLowerCase().includes(userName.toLowerCase());

    if (!isOwner && !isHrSpoc) {
      return res.status(403).json({ success: false, message: "Permission denied" });
    }

    vacancy.isEnabled = !vacancy.isEnabled;
    await vacancy.save();

    res.json({
      success: true,
      isEnabled: vacancy.isEnabled,
      message: vacancy.isEnabled ? "Vacancy enabled" : "Vacancy disabled",
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─── PUBLIC: SUBMIT APPLICATION ────────────────────────────────────────────────
const submitApplication = async (req, res) => {
  try {
    const { token } = req.params;
    const vacancy = await JobVacancy.findOne({ uniqueLink: token });

    if (!vacancy) return res.status(404).json({ success: false, message: "Job not found" });
    if (!vacancy.isEnabled) return res.status(403).json({ success: false, message: "This vacancy is closed" });

    const {
      fullName, email, phone, gender, dob, qualification,
      gradFrom, gradTo, gradBranch, gradGpa,
      pgFrom, pgTo, pgBranch, pgGpa,
      experience, currentEmployer, currentDesignation, currentCtc,
      preferredLocation, designation, mailingAddress,
    } = req.body;

    if (!fullName || !email) {
      return res.status(400).json({ success: false, message: "Full name & email are mandatory!" });
    }

    // Check for duplicate application — same email + same designation for this vacancy
    const appliedDesignation = designation || (vacancy.designations[0] || "");
    const duplicate = await JobApplication.findOne({
      vacancyId: vacancy._id,
      email: email.toLowerCase().trim(),
      designation: appliedDesignation,
    });

    if (duplicate) {
      return res.status(409).json({
        success: false,
        duplicate: true,
        message: `You have already applied for the position of ${appliedDesignation} under ${vacancy.projectName}.`,
      });
    }

    // Handle resume file — save to MongoDB
    let resumeFileName = "";
    let resumePath = "";
    if (req.files && req.files.resume && req.files.resume[0]) {
      const resumeFile = req.files.resume[0];
      resumeFileName = resumeFile.originalname;

      const savedResume = await saveFileToMongo(resumeFile, {
        category: "resume",
        relatedEntityType: "JobApplication",
        metadata: { applicantName: fullName, applicantEmail: email },
      });

      resumePath = `mongofile:${savedResume._id}`;
      console.log(`[SubmitApplication] Resume saved to MongoDB: ${savedResume._id}`);
    }

    // Handle extra documents — save to MongoDB
    const extraDocuments = [];
    if (req.files && req.files.extraDocs) {
      const extraDocsFiles = req.files.extraDocs;
      const extraDocsNames = Array.isArray(req.body.extraDocsNames)
        ? req.body.extraDocsNames
        : [req.body.extraDocsNames].filter(Boolean);

      for (let i = 0; i < extraDocsFiles.length; i++) {
        const file = extraDocsFiles[i];
        const savedDoc = await saveFileToMongo(file, {
          category: "resume",
          relatedEntityType: "JobApplication",
          metadata: { applicantName: fullName, docTitle: extraDocsNames[i] || `Document ${i + 1}` },
        });

        extraDocuments.push({
          fileName: file.originalname,
          path: `mongofile:${savedDoc._id}`,
          title: extraDocsNames[i] || `Document ${i + 1}`,
        });
      }
      console.log(`[SubmitApplication] ${extraDocuments.length} extra documents saved to MongoDB`);
    }

    const application = await JobApplication.create({
      vacancyId: vacancy._id,
      projectName: vacancy.projectName,
      hrSpoc: vacancy.hrSpoc,
      postedByName: vacancy.postedByName,
      designation: designation || (vacancy.designations[0] || ""),
      fullName, email, phone, gender, dob, qualification,
      gradFrom, gradTo, gradBranch, gradGpa,
      pgFrom, pgTo, pgBranch, pgGpa,
      experience, currentEmployer, currentDesignation,
      currentCtc: currentCtc ? String(currentCtc) : "",
      preferredLocation,
      mailingAddress,
      resumeFileName,
      resumePath,
      extraDocuments,
    });

    // Increment application count
    await JobVacancy.findByIdAndUpdate(vacancy._id, { $inc: { applicationCount: 1 } });

    // ── Auto-create portal account + send email (non-blocking) ────────────────
    try {
      const existingUser = await User.findOne({ email: email.toLowerCase().trim() });

      if (!existingUser) {
        // New user — create account and send credentials
        const firstName = fullName.trim().split(/\s+/)[0].toLowerCase();
        const digits = Math.floor(100 + Math.random() * 900); // 100–999
        const rawPassword = `${firstName}@${digits}`;

        const newUser = new User({
          employeeName: fullName,
          email: email.toLowerCase().trim(),
          password: rawPassword, // pre-save hook will hash it
          employeeType: "Employee",
          phone: phone || "",
          isActive: true,
        });

        await newUser.save();

        await JobApplication.findByIdAndUpdate(application._id, {
          portalUserId: newUser._id.toString(),
        });

        console.log(`[SubmitApplication] Portal account created for ${email} → _id: ${newUser._id}`);

        await sendMail({
          to: email,
          subject: "Application Received — Your NISG Portal Credentials",
          html: `
            <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;padding:30px;border:1px solid #e0e0e0;border-radius:8px;">
              <img src="https://saral.nisg.org/logo.png" alt="NISG Logo" style="height:50px;margin-bottom:20px;display:block;">
              <h2 style="color:#243447;">Welcome, ${fullName}!</h2>
              <p style="color:#444;line-height:1.7;">
                Your application has been received. A portal account has been created for you.
              </p>
              <div style="background:#f0f7ff;border-left:4px solid #006DB7;padding:14px 18px;border-radius:6px;margin:20px 0;">
                <p style="margin:0;font-size:14px;color:#004a8f;font-weight:700;">Your Login Credentials</p>
                <p style="margin:8px 0 0;font-size:14px;color:#333;">
                  <strong>User ID:</strong> ${email.toLowerCase().trim()}<br>
                  <strong>Password:</strong> ${rawPassword}
                </p>
              </div>
              <p style="color:#444;line-height:1.7;">Please login with the credentials to check the status of your application and to update your details.</p>
              <br>
              <p style="color:#888;font-size:13px;">Warm regards,<br><strong>HR Team — NISG</strong><br>National Institute for Smart Government</p>
            </div>
          `,
        });

        console.log(`[SubmitApplication] Credentials email sent to ${email}`);

      } else {
        // Existing user — link their _id to this application, send confirmation only (no credentials)
        await JobApplication.findByIdAndUpdate(application._id, {
          portalUserId: existingUser._id.toString(),
        });

        await sendMail({
          to: email,
          subject: "Application Received — NISG",
          html: `
            <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;padding:30px;border:1px solid #e0e0e0;border-radius:8px;">
              <img src="https://saral.nisg.org/logo.png" alt="NISG Logo" style="height:50px;margin-bottom:20px;display:block;">
              <h2 style="color:#243447;">Thank you, ${fullName}!</h2>
              <p style="color:#444;line-height:1.7;">
                Your application for <strong>${designation || vacancy.designations[0] || 'the applied role'}</strong>
                ${vacancy.projectName ? `under the project <strong>${vacancy.projectName}</strong>` : ''}
                has been received successfully.
              </p>
              <p style="color:#444;line-height:1.7;">
                Our team will review your profile and get back to you with the next steps shortly.
              </p>
              <br>
              <p style="color:#888;font-size:13px;">Warm regards,<br><strong>HR Team — NISG</strong><br>National Institute for Smart Government</p>
            </div>
          `,
        });

        console.log(`[SubmitApplication] Confirmation email sent to existing user ${email}`);
      }
    } catch (userErr) {
      console.error("[SubmitApplication] User account/email error:", userErr.message);
    }
    // ─────────────────────────────────────────────────────────────────────────

    res.json({ success: true, message: "Application submitted successfully!", applicationId: application._id });
  } catch (err) {
    console.error("submitApplication error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─── LIST APPLICATIONS FOR A VACANCY (HR dashboard) ────────────────────────────
const listApplications = async (req, res) => {
  try {
    const user = req.user;
    if (!user) {
      return res.status(401).json({ success: false, message: "User not found in request" });
    }

    const userName = user.fullName || user.name || user.employeeName || "";
    const userEmail = (user.email || "").toLowerCase();

    console.log(`[listApplications] User: ${userName} (${userEmail}), ID: ${user._id}, Role: ${user.employeeType}`);

    const myVacancies = await JobVacancy.find({
      $or: [
        { postedBy: user._id },
        { postedByName: { $regex: new RegExp(userName, "i") } },
        { hrSpoc: { $regex: new RegExp(userName, "i") } },
        { hrSpoc: { $regex: new RegExp(userEmail, "i") } },
      ],
    }).select("_id _sid projectName designations");

    const vacancyIds = myVacancies.map(v => v._id);
    console.log(`[listApplications] Found vacancies: ${vacancyIds.length}, IDs: ${vacancyIds.map(id => id.toString()).join(", ")}`);

    if (vacancyIds.length === 0) {
      console.log(`[listApplications] No vacancies found for user`);
      return res.json({ success: true, applications: [], vacancyCount: 0 });
    }

    let query = { vacancyId: { $in: vacancyIds } };

    // STEP 4 - Filter by status and projectName if provided
    if (req.query.status) query.status = req.query.status;
    if (req.query.projectName) {
      const escapedQuery = req.query.projectName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      query.projectName = new RegExp(`^${escapedQuery}$`, "i");
    }

    const applications = await JobApplication.find(query)
      .sort({ createdAt: -1 })
      .lean();

    console.log(`[listApplications] Found applications: ${applications.length}`);

    res.json({ success: true, applications: applications || [], vacancyCount: vacancyIds.length });
  } catch (err) {
    console.error("[listApplications] Error:", err);
    res.status(500).json({ success: false, message: err.message || "Internal server error" });
  }
};

// ─── GET SINGLE APPLICATION ─────────────────────────────────────────────────────
const getApplication = async (req, res) => {
  try {
    const app = await JobApplication.findById(req.params.id);
    if (!app) return res.status(404).json({ success: false, message: "Application not found" });

    const user = req.user;
    const vacancy = await JobVacancy.findById(app.vacancyId);

    if (vacancy) {
      const userName = user.fullName || user.name || "";
      const userEmail = (user.email || "").toLowerCase();
      const isOwner = vacancy.postedBy?.toString() === user._id.toString();
      const isHrSpoc = (vacancy.hrSpoc || "").toLowerCase().includes(userName.toLowerCase()) ||
        (vacancy.hrSpoc || "").toLowerCase().includes(userEmail);
      const isPostedByName = (vacancy.postedByName || "").toLowerCase() === userName.toLowerCase();

      if (!isOwner && !isHrSpoc && !isPostedByName) {
        return res.status(403).json({ success: false, message: "Permission denied" });
      }
    }

    res.json({ success: true, application: app });
  } catch (err) {
    console.error("[getApplication] Error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─── DOWNLOAD RESUME ───────────────────────────────────────────────────────────
const downloadResume = async (req, res) => {
  try {
    const { id } = req.params;
    const app = await JobApplication.findById(id);

    if (!app) return res.status(404).json({ success: false, message: "Application not found" });

    const user = req.user;
    const vacancy = await JobVacancy.findById(app.vacancyId);
    if (vacancy) {
      const userName = user.fullName || user.name || user.employeeName || "";
      const userEmail = (user.email || "").toLowerCase();
      const isOwner = vacancy.postedBy?.toString() === user._id.toString();
      const isHrSpoc = (vacancy.hrSpoc || "").toLowerCase().includes(userName.toLowerCase()) ||
        (vacancy.hrSpoc || "").toLowerCase().includes(userEmail);
      const isPostedByName = (vacancy.postedByName || "").toLowerCase() === userName.toLowerCase();

      if (!isOwner && !isHrSpoc && !isPostedByName && user.employeeType !== 'Admin' && user.employeeType !== 'System Admin') {
        return res.status(403).json({ success: false, message: "Permission denied to download this resume" });
      }
    }

    if (!app.resumePath && !app.resumeFileName) {
      return res.status(404).json({ success: false, message: "Resume not found in records" });
    }

    // Check if stored in MongoDB (new format: "mongofile:<id>")
    if (app.resumePath && app.resumePath.startsWith("mongofile:")) {
      const mongoId = app.resumePath.replace("mongofile:", "");
      const mongoFile = await MongoFile.findById(mongoId);

      if (mongoFile && mongoFile.gridfsId) {
        const filename = app.resumeFileName || mongoFile.originalName || "resume.pdf";
        res.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(filename)}"`);
        res.setHeader("Content-Type", mongoFile.mimeType);
        res.setHeader("Content-Length", mongoFile.size);

        try {
          const downloadStream = openDownloadStream(mongoFile.gridfsId);
          downloadStream.on("error", (error) => {
            console.error("GridFS download error:", error);
            if (!res.headersSent) {
              res.status(500).json({ success: false, message: "Error reading file from database" });
            }
          });
          return downloadStream.pipe(res);
        } catch (streamErr) {
          console.error("GridFS stream error:", streamErr);
          return res.status(500).json({ success: false, message: "Error opening file stream" });
        }
      } else {
        const rawDoc = await mongoose.connection.db.collection('mongofiles').findOne({ _id: mongoFile._id });
        if (rawDoc && rawDoc.data) {
          const filename = app.resumeFileName || mongoFile.originalName || "resume.pdf";
          res.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(filename)}"`);
          res.setHeader("Content-Type", mongoFile.mimeType);

          const buffer = Buffer.isBuffer(rawDoc.data) ? rawDoc.data : (rawDoc.data.buffer || rawDoc.data);
          res.setHeader("Content-Length", buffer.length);
          return res.send(buffer);
        }
      }

      return res.status(404).json({ success: false, message: "Resume file not found in database" });
    }

    // ─── BACKWARD COMPAT: Try disk paths for old files ─────────────
    let filePath = null;
    const possiblePaths = [];
    let extractedFilename = app.resumeFileName || "";

    if (app.resumePath && app.resumePath.includes("/resumes/")) {
      const match = app.resumePath.match(/\/resumes\/([^\/]+)$/);
      if (match && match[1]) {
        extractedFilename = match[1];
      }
    } else if (app.resumePath && !app.resumePath.includes("/uploads/") && !extractedFilename) {
      extractedFilename = app.resumePath;
    }

    if (app.resumePath && !app.resumePath.includes("/var/www")) {
      const newPath = path.join(__dirname, "..", "..", "uploads", app.resumePath);
      possiblePaths.push(newPath);
    }

    if (extractedFilename) {
      possiblePaths.push(path.join(__dirname, "..", "..", "uploads", "resumes", extractedFilename));
    }

    if (app.resumePath && app.resumePath.includes("/var/www")) {
      possiblePaths.push(app.resumePath);
    }

    for (const tryPath of possiblePaths) {
      if (fs.existsSync(tryPath)) {
        filePath = tryPath;
        break;
      }
    }

    if (!filePath) {
      console.error("Resume not found at any possible location:", {
        resumePath: app.resumePath,
        resumeFileName: app.resumeFileName,
        extractedFilename,
        possiblePaths
      });
      return res.status(404).json({
        success: false,
        message: "Resume file not found on server. It may have been deleted.",
        debug: {
          storedPath: app.resumePath,
          storedFileName: app.resumeFileName,
          extractedFilename,
          checkedPaths: possiblePaths
        }
      });
    }

    const filename = extractedFilename || path.basename(filePath) || "resume.pdf";
    res.download(filePath, filename, (err) => {
      if (err) {
        console.error("File download error:", err);
        if (!res.headersSent) {
          res.status(500).json({ success: false, message: "Error downloading file" });
        }
      }
    });
  } catch (err) {
    console.error("downloadResume error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─── DOWNLOAD EXTRA DOC ────────────────────────────────────────────────────────
const downloadExtraDoc = async (req, res) => {
  try {
    const { id, docId } = req.params;
    const app = await JobApplication.findById(id);

    if (!app) return res.status(404).json({ success: false, message: "Application not found" });

    const doc = app.extraDocuments.id(docId);
    if (!doc) return res.status(404).json({ success: false, message: "Document not found" });

    if (doc.path && doc.path.startsWith("mongofile:")) {
      const mongoId = doc.path.replace("mongofile:", "");
      const mongoFile = await MongoFile.findById(mongoId);

      if (mongoFile && mongoFile.gridfsId) {
        const filename = doc.fileName || mongoFile.originalName || "document";
        res.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(filename)}"`);
        res.setHeader("Content-Type", mongoFile.mimeType);
        res.setHeader("Content-Length", mongoFile.size);

        try {
          const downloadStream = openDownloadStream(mongoFile.gridfsId);
          downloadStream.on("error", (error) => {
            console.error("GridFS download error:", error);
            if (!res.headersSent) {
              res.status(500).json({ success: false, message: "Error reading file from database" });
            }
          });
          return downloadStream.pipe(res);
        } catch (streamErr) {
          console.error("GridFS stream error:", streamErr);
          return res.status(500).json({ success: false, message: "Error opening file stream" });
        }
      } else {
        const rawDoc = await mongoose.connection.db.collection('mongofiles').findOne({ _id: mongoFile._id });
        if (rawDoc && rawDoc.data) {
          const filename = doc.fileName || mongoFile.originalName || "document";
          res.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(filename)}"`);
          res.setHeader("Content-Type", mongoFile.mimeType);

          const buffer = Buffer.isBuffer(rawDoc.data) ? rawDoc.data : (rawDoc.data.buffer || rawDoc.data);
          res.setHeader("Content-Length", buffer.length);
          return res.send(buffer);
        }
      }

      return res.status(404).json({ success: false, message: "Document file not found in database" });
    }

    // ─── BACKWARD COMPAT: disk path fallback ───
    const filePath = path.join(__dirname, "..", "..", "uploads", doc.path);

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ success: false, message: "File not found on server" });
    }

    res.download(filePath, doc.fileName || "document");
  } catch (err) {
    console.error("downloadExtraDoc error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─── UPDATE APPLICATION STATUS ────────────────────────────────────────────────
const updateApplicationStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, rejectionReason } = req.body;

    if (!["new", "reviewed", "shortlisted", "hired", "rejected"].includes(status)) {
      return res.status(400).json({ success: false, message: "Invalid status" });
    }

    const app = await JobApplication.findById(id);
    if (!app) return res.status(404).json({ success: false, message: "Application not found" });

    const user = req.user;
    const vacancy = await JobVacancy.findById(app.vacancyId);
    if (vacancy) {
      const userName = user.fullName || user.name || user.employeeName || "";
      const userEmail = (user.email || "").toLowerCase();
      const isOwner = vacancy.postedBy?.toString() === user._id.toString();
      const isHrSpoc = (vacancy.hrSpoc || "").toLowerCase().includes(userName.toLowerCase()) ||
        (vacancy.hrSpoc || "").toLowerCase().includes(userEmail);
      const isPostedByName = (vacancy.postedByName || "").toLowerCase() === userName.toLowerCase();

      if (!isOwner && !isHrSpoc && !isPostedByName && user.employeeType !== 'Admin' && user.employeeType !== 'System Admin') {
        return res.status(403).json({ success: false, message: "Permission denied to update status" });
      }
    }

    app.status = status;
    await app.save();

    // Send shortlist email via HR user's Outlook (non-blocking)
    if (status === 'shortlisted') {
      const toEmail = app.email || app.applicantEmail || '';
      const toName = app.fullName || app.name || app.applicantName || 'Applicant';
      const desig = app.designation || app.appliedDesignation || '';
      const project = app.projectName || (vacancy ? vacancy.projectName : '') || '';

      if (toEmail) {
        sendMailAsUser(user._id, {
          to: toEmail,
          subject: `Your Application has been Shortlisted!`,
          html: `
            <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;padding:30px;border:1px solid #e0e0e0;border-radius:8px;">
              <img src="https://saral.nisg.org/logo.png" alt="NISG Logo" style="height:50px;margin-bottom:20px;display:block;">
              <h2 style="color:#243447;">Congratulations, ${toName}!</h2>
              <p style="color:#444;line-height:1.7;">
                We are pleased to inform you that your application for the position of
                <strong>${desig || 'the applied role'}</strong>
                ${project ? `under the project <strong>${project}</strong>` : ''}
                has been <strong style="color:#006DB7;">shortlisted</strong>.
              </p>
              <p style="color:#444;line-height:1.7;">
                Your profile will now be forwarded to the relevant department for further evaluation.
                Our team will reach out to you shortly with the next steps.
              </p>
              <p style="color:#444;line-height:1.7;">
                Thank you for your interest in NISG. We appreciate the time and effort you have put into your application.
              </p>
              <br>
              <p style="color:#888;font-size:13px;">Warm regards,<br><strong>HR Team — NISG</strong><br>National Institute for Smart Government</p>
            </div>
          `,
        }).catch(err => console.error('[shortlistEmail] Failed to send via user account:', err.message));
      }
    }

    // Send rejection email via HR user's Outlook (non-blocking)
    /*
    if (status === 'rejected') {
      const toEmail = app.email || app.applicantEmail || '';
      const toName = app.fullName || app.name || app.applicantName || 'Applicant';
      const desig = app.designation || app.appliedDesignation || '';
      const project = app.projectName || (vacancy ? vacancy.projectName : '') || '';
      const reason = rejectionReason || 'eligibility';

      const reasonTextMap = {
        skills: 'Required Skills Not Met',
        qualification: 'Educational Qualification Not Met',
        experience: 'Insufficient Work Experience',
        eligibility: 'Eligibility Criteria Not Met',
      };

      const reasonDetailMap = {
        skills: 'After a thorough review of your profile, we found that the technical and functional skills required for this role are not sufficient.',
        qualification: 'Upon careful evaluation, we noted that your educational background does not meet the minimum qualification criteria specified for this position.',
        experience: 'After reviewing your application, we determined that the relevant work experience required for this role has not been met at this time.',
        eligibility: 'Following a detailed assessment of your application, we found that one or more of the eligibility conditions specified for this position have not been fulfilled.',
      };

      const reasonLabel = reasonTextMap[reason] || reasonTextMap.eligibility;
      const reasonDetail = reasonDetailMap[reason] || reasonDetailMap.eligibility;

      if (toEmail) {
        sendMailAsUser(user._id, {
          to: toEmail,
          subject: `Update on Your Application — ${desig || 'Position'} at NISG`,
          html: `
            <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;padding:30px;border:1px solid #e0e0e0;border-radius:8px;">
              <img src="https://saral.nisg.org/logo.png" alt="NISG Logo" style="height:50px;margin-bottom:20px;display:block;">
              <h2 style="color:#243447;">Dear ${toName},</h2>
              <p style="color:#444;line-height:1.7;">
                Thank you for applying for the position of <strong>${desig || 'the applied role'}</strong>
                ${project ? `under the project <strong>${project}</strong>` : ''} at NISG.
              </p>
              <p style="color:#444;line-height:1.7;">
                After careful consideration, we regret to inform you that we are unable to move
                forward with your application at this time.
              </p>
              <div style="background:#fff5f5;border-left:4px solid #d32f2f;padding:14px 18px;border-radius:6px;margin:20px 0;">
                <p style="margin:0;font-size:14px;color:#b71c1c;font-weight:700;">Reason: ${reasonLabel}</p>
                <p style="margin:8px 0 0;font-size:14px;color:#555;line-height:1.6;">${reasonDetail}</p>
              </div>
              <p style="color:#444;line-height:1.7;">
                We encourage you to continue developing your skills and experience, and to explore
                future openings at NISG that may be a strong fit for your profile.
                We wish you the very best in your career journey.
              </p>
              <br>
              <p style="color:#888;font-size:13px;">Warm regards,<br><strong>HR Team — NISG</strong><br>National Institute for Smart Government</p>
            </div>
          `,
        }).catch(err => console.error('[rejectionEmail] Failed to send via user account:', err.message));
      }
    }
    */

    res.json({ success: true, message: "Application status updated successfully", status: app.status });
  } catch (err) {
    console.error("updateApplicationStatus error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
};

module.exports = {
  postVacancy,
  listVacancies,
  getVacancyByToken,
  listPublicVacancies,
  toggleVacancy,
  submitApplication,
  listApplications,
  getApplication,
  downloadResume,
  downloadExtraDoc,
  updateApplicationStatus,
};