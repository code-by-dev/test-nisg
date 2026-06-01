const express = require("express");
const multer = require("multer");

const {
  submitOnboarding,
  listOnboarding,
  getOnboardingById,
  getEmployeeNames,
  getProjects,
  getDesignationsByProject,
  employeeLogin,
  sendCredentialsEmail,
  debugList,
} = require("../controllers/onboardingController");

const path = require("path");

// Memory storage — files go to MongoDB, not disk
const storage = multer.memoryStorage();

const upload = multer({
  storage: storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.originalname && path.extname(file.originalname).toLowerCase() !== ".pdf") {
      return cb(new Error("Only PDF documents are allowed"));
    }
    cb(null, true);
  },
});

const router = express.Router();

// ✅ PREFIX EVERYTHING PROPERLY

router.post("/submit-form", upload.any(), submitOnboarding);

router.get("/debug-list", debugList);

// 🔥 CHANGE THIS (IMPORTANT)
router.get("/list", listOnboarding);

router.get("/employee-names", getEmployeeNames);
router.get("/get-projects", getProjects);
router.get("/get-designations", getDesignationsByProject);
router.get("/view/:id", getOnboardingById);

router.get("/", listOnboarding);
router.post("/", upload.any(), submitOnboarding);

router.post("/employee-login", employeeLogin);
router.post("/send-credentials-email", sendCredentialsEmail);

module.exports = router;
