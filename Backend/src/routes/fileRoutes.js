const express = require("express");
const router = express.Router();
const { protect } = require("../middleware/auth");
const { upload } = require("../config/multer");
const rateLimit = require("express-rate-limit");
const {
  uploadFile,
  downloadFile,
  viewFile,
  deleteFile,
  getFileDetails,
  listUserFiles,
  listAllFiles,
  getFileStatistics,
} = require("../controllers/fileController");

// ===========================
// RATE LIMITERS
// ===========================

const uploadLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 20,
  message: "Too many file uploads, please try again later.",
  standardHeaders: true,
  legacyHeaders: false,
});

const downloadLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 100,
  message: "Too many downloads, please try again later.",
  standardHeaders: true,
  legacyHeaders: false,
});

// ===========================
// PUBLIC VIEW ROUTE (no auth for backward compat)
// ===========================

// View file inline in browser (for images, PDFs served to pages)
router.get("/view/:fileId", viewFile);

// ===========================
// AUTHENTICATED ROUTES
// ===========================

// Upload file
router.post("/upload", protect, uploadLimiter, upload.single("file"), uploadFile);

// Download file
router.get("/download/:fileId", protect, downloadLimiter, downloadFile);

// Get file details
router.get("/details/:fileId", protect, getFileDetails);

// List user's files
router.get("/my-files", protect, listUserFiles);

// Get file statistics
router.get("/statistics", protect, getFileStatistics);

// ===========================
// ADMIN ONLY
// ===========================

// List all files (admin)
router.get("/admin/all-files", protect, listAllFiles);

// Delete file
router.delete("/:fileId", protect, deleteFile);

module.exports = router;
