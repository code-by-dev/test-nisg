const express = require("express");
const router = express.Router();
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { protect } = require("../middleware/auth");
const JobApplication = require("../models/JobApplication");

// POST /api/applicant/login
router.post("/login", async (req, res) => {
  try {
    const { userId, password } = req.body;

    if (!userId || !password) {
      return res.status(400).json({ success: false, message: "User ID and password are required." });
    }

    // userId sent from frontend is the email address
    const user = await User.findOne({
      email: userId.toLowerCase().trim(),
      employeeType: "Employee",
    });

    if (!user) {
      return res.status(401).json({ success: false, message: "Invalid credentials." });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: "Invalid credentials." });
    }

    // Use 'userId' as the JWT payload key to match the existing auth middleware
    const token = jwt.sign(
      { userId: user._id, email: user.email, employeeType: user.employeeType },
      process.env.JWT_SECRET,
      { expiresIn: "7d" }
    );

    res.json({
      success: true,
      token,
      applicant: {
        id: user._id,
        name: user.employeeName,
        email: user.email,
      },
    });
  } catch (err) {
    console.error("[ApplicantLogin]", err.message);
    res.status(500).json({ success: false, message: "Server error." });
  }
});

// GET /api/applicant/my-applications  (JWT protected)
router.get("/my-applications", protect, async (req, res) => {
  try {
    const applications = await JobApplication.find({
      email: req.user.email.toLowerCase().trim(),
    })
      .select("projectName designation createdAt status updatedAt")
      .sort({ createdAt: -1 });

    res.json({ success: true, applications });
  } catch (err) {
    console.error("[MyApplications]", err.message);
    res.status(500).json({ success: false, message: "Server error." });
  }
});

// ── Multer (memory storage) ──────────────────────────────────────────────────
const multer = require("multer");
const path = require("path");
const { saveFileToMongo } = require("../config/multer");

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = [".pdf", ".doc", ".docx"];
    if (allowed.includes(path.extname(file.originalname).toLowerCase())) cb(null, true);
    else cb(new Error("Only PDF, DOC, DOCX allowed"), false);
  }
});

const { downloadResume, downloadExtraDoc } = require("../controllers/jobController");

// ── GET single application (applicant can only see their own) ─────────────────
router.get("/applications/:id", protect, async (req, res) => {
  try {
    const app = await JobApplication.findById(req.params.id);
    if (!app) return res.status(404).json({ success: false, message: "Application not found." });
    if (app.email !== req.user.email.toLowerCase().trim())
      return res.status(403).json({ success: false, message: "Access denied." });
    res.json({ success: true, application: app });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── Download resume / extra doc for applicant ─────────────────────────────────
router.get("/applications/:id/resume", protect, downloadResume);
router.get("/applications/:id/extra-doc/:docId", protect, downloadExtraDoc);

// ── PUT update application (applicant can only update their own) ──────────────
router.put("/applications/:id", protect, upload.any(), async (req, res) => {
  try {
    const app = await JobApplication.findById(req.params.id);
    if (!app) return res.status(404).json({ success: false, message: "Application not found." });
    if (app.email !== req.user.email.toLowerCase().trim())
      return res.status(403).json({ success: false, message: "Access denied." });

    const b = req.body;

    // Update text fields
    const textFields = [
      'fullName', 'email', 'phone', 'gender', 'dob', 'preferredLocation',
      'qualification', 'gradTo', 'gradBranch', 'gradGpa',
      'pgTo', 'pgBranch', 'pgGpa',
      'experience', 'currentEmployer', 'currentDesignation', 'currentCtc'
    ];
    textFields.forEach(f => { if (b[f] !== undefined) app[f] = b[f]; });

    // Replace resume
    const resumeFile = (req.files || []).find(f => f.fieldname === 'resumeReplace');
    if (resumeFile) {
      const saved = await saveFileToMongo(resumeFile, {
        category: "resume",
        relatedEntityType: "JobApplication",
        metadata: { applicantName: app.fullName, applicantEmail: app.email },
      });
      app.resumeFileName = resumeFile.originalname;
      app.resumePath = `mongofile:${saved._id}`;
    }

    // Replace existing extra docs (dynamic field names: extraDocReplace_<id>)
    for (const file of (req.files || [])) {
      if (file.fieldname.startsWith('extraDocReplace_')) {
        const docId = file.fieldname.replace('extraDocReplace_', '');
        const doc = app.extraDocuments.id(docId);
        if (doc) {
          const saved = await saveFileToMongo(file, {
            category: "resume",
            relatedEntityType: "JobApplication",
            metadata: { applicantName: app.fullName, docTitle: doc.title },
          });
          doc.fileName = file.originalname;
          doc.path = `mongofile:${saved._id}`;
        }
      }
    }

    // Add new extra docs
    const newDocFiles = (req.files || []).filter(f => f.fieldname === 'newExtraDocs');
    const titles = Array.isArray(b.newExtraDocTitles)
      ? b.newExtraDocTitles
      : (b.newExtraDocTitles ? [b.newExtraDocTitles] : []);
    for (let i = 0; i < newDocFiles.length; i++) {
      const file = newDocFiles[i];
      const saved = await saveFileToMongo(file, {
        category: "resume",
        relatedEntityType: "JobApplication",
        metadata: { applicantName: app.fullName, docTitle: titles[i] || `Document` },
      });
      app.extraDocuments.push({
        fileName: file.originalname,
        path: `mongofile:${saved._id}`,
        title: titles[i] || `Document`,
      });
    }

    await app.save();
    res.json({ success: true, application: app });
  } catch (err) {
    console.error("[UpdateApplication]", err.message);
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/applicant
router.get('/', async (req, res) => {
  try {
    const q = {};
    if (req.query.projectName) {
      q.projectName = new RegExp(req.query.projectName, 'i');
    }
    if (req.query.status) {
      q.status = new RegExp('^' + req.query.status + '$', 'i');
    }
    const applications = await JobApplication.find(q)
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    res.json({ success: true, applications });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
