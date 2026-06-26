const express = require("express");
const multer  = require("multer");
const path    = require("path");
const { protect } = require("../middleware/auth");
const Application = require("../models/JobApplication");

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
  updateApplicationStatus,
} = require("../controllers/jobController");

const router = express.Router();

// Memory storage — files go to MongoDB, not disk
const storage = multer.memoryStorage();

const upload = multer({ 
  storage, 
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = [".pdf", ".doc", ".docx"];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowed.includes(ext)) {
      cb(null, true);
    } else {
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

router.get('/applications/by-email/:email', protect, async (req, res) => {
  try {
    const application = await Application.findOne({
      email: req.params.email
    }).sort({ createdAt: -1 }); // get most recent if multiple

    if (!application) return res.json({ success: false, message: 'No application found' });

    function normalizeDOB(dob) {
      if (!dob) return '';
      // Already YYYY-MM-DD
      if (/^\d{4}-\d{2}-\d{2}$/.test(dob)) return dob;
      // ISO string e.g. "2000-06-15T00:00:00.000Z"
      if (dob instanceof Date || dob.toString().includes('T')) {
        return new Date(dob).toISOString().split('T')[0];
      }
      // DD/MM/YYYY
      if (/^\d{2}\/\d{2}\/\d{4}$/.test(dob)) {
        const [d, m, y] = dob.split('/');
        return `${y}-${m}-${d}`;
      }
      // DD-MM-YYYY
      if (/^\d{2}-\d{2}-\d{4}$/.test(dob)) {
        const [d, m, y] = dob.split('-');
        return `${y}-${m}-${d}`;
      }
      return '';
    }

    console.log('DOB raw value:', application.dob);

    res.json({
      success: true,
      data: {
        dateOfBirth: normalizeDOB(application.dob),
        gender: application.gender || '',
      }
    });
  } catch(err) {
    res.status(500).json({ success: false, message: err.message });
  }
});
router.get("/applications",      protect, listApplications);         // Candidates table
router.get("/applications/:id",  protect, getApplication);           // Single candidate view
router.get("/applications/:id/resume/download", protect, downloadResume); // Download resume
router.get("/applications/:id/extra-doc/:docId", protect, downloadExtraDoc); // Download extra doc
router.patch("/applications/:id/status", protect, updateApplicationStatus); // Update status

// STEP 7: Reassign applicant to a different project/designation
router.patch("/applications/:id/reassign", protect, async (req, res) => {
  try {
    const { projectName, projectCode, designation } = req.body;
    const update = {};
    if (projectName !== undefined) update.projectName = projectName;
    if (projectCode !== undefined) update.projectCode = projectCode;
    if (designation !== undefined) update.designation = designation;

    const updated = await Application.findByIdAndUpdate(
      req.params.id,
      { $set: update },
      { new: true, runValidators: true }
    );

    if (!updated) return res.status(404).json({ success: false, message: "Application not found" });
    res.json({ success: true, application: updated });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
