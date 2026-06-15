/**
 * fileRoutes.js
 * ─────────────────────────────────────────────────────────────────────────────
 * All routes are mounted at /api/files (see app.js).
 *
 * Route map:
 *
 *   POST   /api/files/upload              → upload a file to GridFS
 *   GET    /api/files/my-files            → list current user's files
 *   GET    /api/files/all-files           → list ALL files (HR Admin only)
 *   GET    /api/files/statistics          → file stats for current user
 *   GET    /api/files/:id                 → get metadata for one file
 *   GET    /api/files/:id/view            → stream file inline (authenticated)
 *   GET    /api/files/:id/download        → stream file as attachment (authenticated)
 *   DELETE /api/files/:id                 → delete from GridFS + metadata
 *
 * Auth/Role strategy:
 *   - All routes require `protect` (JWT)
 *   - /all-files additionally requires `authorizeHRAdmin`
 *   - /view and /download require at minimum a valid JWT (authorizeHR used
 *     so any HR-role user can stream documents they are entitled to see)
 * ─────────────────────────────────────────────────────────────────────────────
 */

"use strict";

const express = require("express");
const router = express.Router();
const rateLimit = require("express-rate-limit");

const { protect } = require("../middleware/auth");
const { authorizeHRAdmin, authorizeHR } = require("../middleware/authorizeRole");
const { upload } = require("../config/multer");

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

// ─────────────────────────────────────────────
// Rate limiters
// ─────────────────────────────────────────────

const uploadLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 20,
  message: {
    success: false,
    message: "Too many file uploads from this IP, please try again after an hour.",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

const downloadLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 100,
  message: {
    success: false,
    message: "Too many download/view requests, please try again after an hour.",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// ─────────────────────────────────────────────
// NOTE: Static/named routes MUST be declared BEFORE /:id routes,
// otherwise Express matches "my-files", "all-files", "statistics"
// as the :id segment.
// ─────────────────────────────────────────────

// ── Upload ───────────────────────────────────────────────────────────────────
// POST /api/files/upload
router.post(
  "/upload",
  protect,
  authorizeHR,
  uploadLimiter,
  upload.single("file"),
  uploadFile
);

// ── List current user's files ─────────────────────────────────────────────────
// GET /api/files/my-files?category=resume&limit=20&skip=0
router.get("/my-files", protect, authorizeHR, listUserFiles);

// ── List ALL files (HR Admin / System Admin only) ─────────────────────────────
// GET /api/files/all-files?category=resume&uploadedBy=<userId>&limit=50&skip=0
router.get("/all-files", protect, authorizeHRAdmin, listAllFiles);

// ── File statistics for current user ─────────────────────────────────────────
// GET /api/files/statistics
router.get("/statistics", protect, authorizeHR, getFileStatistics);

// ─────────────────────────────────────────────
// Parameterised routes  (:id)
// ─────────────────────────────────────────────

// ── View file inline (authenticated, any HR role) ────────────────────────────
// GET /api/files/:id/view
// Streams PDF, image, DOCX etc. directly to the browser without a download prompt.
router.get("/:id/view", protect, authorizeHR, downloadLimiter, viewFile);

// ── Download file as attachment ───────────────────────────────────────────────
// GET /api/files/:id/download
router.get("/:id/download", protect, authorizeHR, downloadLimiter, downloadFile);

// ── Get file metadata ─────────────────────────────────────────────────────────
// GET /api/files/:id
router.get("/:id", protect, authorizeHR, getFileDetails);

// ── Delete file ───────────────────────────────────────────────────────────────
// DELETE /api/files/:id
// GridFS binary is deleted first, then the metadata document (enforced in service).
router.delete("/:id", protect, authorizeHRAdmin, deleteFile);

module.exports = router;
