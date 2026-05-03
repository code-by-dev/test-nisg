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
} = require("../controllers/jobController");

const router = express.Router();

// Multer config for resume uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, path.join(__dirname, "..", "..", "uploads", "resumes"));
  },
  filename: (req, file, cb) => {
    const unique = Date.now() + "-" + Math.round(Math.random() * 1e6);
    cb(null, unique + path.extname(file.originalname));
  },
});
const upload = multer({ storage, limits: { fileSize: 5 * 1024 * 1024 } }); // 5MB max

// ─── PUBLIC ROUTES (no auth) ────────────────────────────────────────────────────
router.get("/public",            listPublicVacancies);               // job.html listing
router.get("/public/:token",     getVacancyByToken);                 // job-description.html
router.post("/apply/:token",     upload.single("resume"), submitApplication); // application-form.html

// ─── PROTECTED ROUTES (auth required) ──────────────────────────────────────────
router.post("/post",             protect, postVacancy);              // Post to website button
router.get("/my-vacancies",      protect, listVacancies);            // HR dashboard vacancies
router.patch("/:id/toggle",      protect, toggleVacancy);            // Enable/disable toggle
router.get("/applications",      protect, listApplications);         // Candidates table
router.get("/applications/:id",  protect, getApplication);           // Single candidate view

module.exports = router;
