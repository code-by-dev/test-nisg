const express = require("express");
const multer = require("multer");

const {
  submitOnboarding,
  listOnboarding,
  getOnboardingById,
  getEmployeeNames,
  employeeLogin,
  sendCredentialsEmail,
  debugList,
} = require("../controllers/onboardingController");

const path = require("path");
const fs = require("fs");

const uploadDir = path.join(__dirname, "..", "..", "uploads", "onboarding");
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname) || ".pdf";
    cb(null, `onb-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
  fileFilter: (_req, file, cb) => {
    if (path.extname(file.originalname).toLowerCase() !== ".pdf") {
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
router.get("/view/:id", getOnboardingById);

router.get("/", listOnboarding);
router.post("/", upload.any(), submitOnboarding);

router.post("/employee-login", employeeLogin);
router.post("/send-credentials-email", sendCredentialsEmail);

module.exports = router;
