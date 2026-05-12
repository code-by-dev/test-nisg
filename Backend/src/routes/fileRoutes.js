const express = require("express");
const router = express.Router();
const { protect } = require("../middleware/auth");
const { authorizeHRAdmin, authorizeHR } = require("../middleware/authorizeRole");
const { upload } = require("../config/multer");
const rateLimit = require("express-rate-limit");
const {
  uploadFile,
  downloadFile,
  deleteFile,
  getFileDetails,
  listUserFiles,
  listAllFiles,
  getFileStatistics
} = require("../controllers/fileController");

// ===========================
// RATE LIMITERS
// ===========================

const uploadLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 20, // Max 20 uploads per hour per IP
  message: "Too many file uploads, please try again later.",
  standardHeaders: true,
  legacyHeaders: false
});

const downloadLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 100, // Max 100 downloads per hour per IP
  message: "Too many downloads, please try again later.",
  standardHeaders: true,
  legacyHeaders: false
});

// ===========================
// AUTHENTICATION REQUIRED
// ===========================

// Upload file (accessible to HR only)
router.post(
  "/upload",
  protect,
  authorizeHR,
  uploadLimiter,
  upload.single("file"),
  uploadFile
);

// Download file
router.get("/download/:fileId", protect, downloadLimiter, downloadFile);

// Get file details
router.get("/details/:fileId", protect, getFileDetails);

// List user's files
router.get("/my-files", protect, listUserFiles);

// Get file statistics
router.get("/statistics", protect, getFileStatistics);

// ===========================
// HR ADMIN ONLY
// ===========================

// List all files (admin)
router.get("/admin/all-files", protect, authorizeHRAdmin, listAllFiles);

// Delete file
router.delete("/:fileId", protect, authorizeHRAdmin, deleteFile);

module.exports = router;

module.exports = router;
