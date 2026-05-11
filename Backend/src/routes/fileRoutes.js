const express = require("express");
const router = express.Router();
const { protect } = require("../middleware/auth");
const { authorizeHRAdmin, authorizeHR } = require("../middleware/authorizeRole");
const { upload } = require("../config/multer");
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
// AUTHENTICATION REQUIRED
// ===========================

// Upload file (accessible to HR only)
router.post(
  "/upload",
  protect,
  authorizeHR,
  upload.single("file"),
  uploadFile
);

// Download file
router.get("/download/:fileId", protect, downloadFile);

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
