const express = require("express");
const multer  = require("multer");
const path    = require("path");
const { protect } = require("../middleware/auth");

const {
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
} = require("../controllers/jobController");

const router = express.Router();

// Multer config for resume uploads
const fs = require("fs");
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const resumesDir = path.join(__dirname, "..", "..", "uploads", "resumes");
    // Ensure directory exists
    if (!fs.existsSync(resumesDir)) {
      console.log(`[Multer] Creating resumes directory: ${resumesDir}`);
      fs.mkdirSync(resumesDir, { recursive: true });
    } else {
      console.log(`[Multer] Resumes directory exists: ${resumesDir}`);
    }
    cb(null, resumesDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || ".pdf";
    const unique = Date.now() + "-" + Math.round(Math.random() * 1e6);
    const filename = unique + ext;
    console.log(`[Multer] Saving file as: ${filename}`);
    cb(null, filename);
  },
});
const upload = multer({ 
  storage, 
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = [".pdf", ".doc", ".docx"];
    const ext = path.extname(file.originalname).toLowerCase();
    console.log(`[Multer] File received: ${file.originalname}, ext: ${ext}`);
    if (allowed.includes(ext)) {
      cb(null, true);
    } else {
      console.log(`[Multer] File rejected - invalid extension: ${ext}`);
      cb(new Error("Only PDF, DOC, DOCX files allowed"), false);
    }
  }
}); // 5MB max

// ─── PUBLIC ROUTES (no auth) ────────────────────────────────────────────────────
router.get("/public",            listPublicVacancies);               // job.html listing
router.get("/public/:token",     getVacancyByToken);                 // job-description.html
router.post("/apply/:token",     upload.fields([{ name: "resume", maxCount: 1 }, { name: "extraDocs" }]), (err, req, res, next) => {
  // Multer error handler
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ success: false, message: "File size too large. Max 5MB allowed." });
    }
    return res.status(400).json({ success: false, message: err.message });
  } else if (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
  next();
}, submitApplication); // application-form.html

// ─── PROTECTED ROUTES (auth required) ──────────────────────────────────────────
router.post("/post",             protect, postVacancy);              // Post to website button
router.get("/my-vacancies",      protect, listVacancies);            // HR dashboard vacancies
router.patch("/:id/toggle",      protect, toggleVacancy);            // Enable/disable toggle
router.get("/applications",      protect, listApplications);         // Candidates table
router.get("/applications/:id",  protect, getApplication);           // Single candidate view
router.get("/applications/:id/resume/download", protect, downloadResume); // Download resume
router.get("/applications/:id/extra-doc/:docId", protect, downloadExtraDoc); // Download extra doc

module.exports = router;
