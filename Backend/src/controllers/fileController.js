/**
 * fileController.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Thin HTTP controller layer — validates requests, delegates to fileService,
 * and returns structured JSON responses with correct HTTP status codes.
 *
 * All binary I/O (GridFS streaming) lives in fileService / gridfsUtils.
 * ─────────────────────────────────────────────────────────────────────────────
 */

"use strict";

const User = require("../models/User");
const { CONFIG, validateUploadedFile } = require("../config/multer");
const {
  uploadFileService,
  streamFileService,
  getFileMetadataService,
  listUserFilesService,
  listAllFilesService,
  deleteFileService,
  getFileStatisticsService,
  isValidObjectId,
} = require("../services/fileService");

// ─────────────────────────────────────────────
// Helper: send a service-layer error as an HTTP response
// ─────────────────────────────────────────────

function sendError(res, error, fallbackStatus = 500) {
  const status = error.statusCode || fallbackStatus;
  return res.status(status).json({
    success: false,
    message: error.message || "An unexpected error occurred",
  });
}

// ─────────────────────────────────────────────
// POST /upload
// ─────────────────────────────────────────────

/**
 * Upload a file: validate → stream to GridFS → save MongoFile metadata.
 */
const uploadFile = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: "No file uploaded" });
    }

    // Run multer-level validation
    const validationErrors = validateUploadedFile(req.file);
    if (validationErrors.length > 0) {
      return res.status(400).json({
        success: false,
        message: "File validation failed",
        errors: validationErrors,
      });
    }

    const { category, relatedEntityType, relatedEntityId, notes } = req.body;

    // Validate category if provided
    if (category && !CONFIG.CATEGORIES.includes(category.toLowerCase())) {
      return res.status(400).json({
        success: false,
        message: `Invalid category. Allowed: ${CONFIG.CATEGORIES.join(", ")}`,
      });
    }

    // Fetch full user record for metadata
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(401).json({ success: false, message: "User not found" });
    }

    const saved = await uploadFileService(req.file, {
      category: (category || "other").toLowerCase(),
      uploadedBy: user,
      relatedEntityType: relatedEntityType || "Other",
      relatedEntityId: relatedEntityId || null,
      notes: notes || "",
      ipAddress: req.ip || req.connection?.remoteAddress || "",
      userAgent: req.get("user-agent") || "",
    });

    return res.status(201).json({
      success: true,
      message: "File uploaded successfully to GridFS",
      data: {
        fileId: saved._id,
        originalFileName: saved.originalName,
        mimeType: saved.mimeType,
        fileSize: saved.size,
        fileSizeReadable: saved.sizeReadable,
        category: saved.category,
        gridfsId: saved.gridfsId,
        uploadedAt: saved.createdAt,
      },
    });
  } catch (error) {
    console.error("[fileController] uploadFile error:", error);
    return sendError(res, error);
  }
};

// ─────────────────────────────────────────────
// GET /files/:id/download
// ─────────────────────────────────────────────

/**
 * Download a file as an attachment (triggers browser Save-As dialog).
 * Streams directly from GridFS — never loads entire file into memory.
 */
const downloadFile = async (req, res) => {
  try {
    const fileId = req.params.id || req.params.fileId;

    if (!fileId) {
      return res.status(400).json({ success: false, message: "File ID is required" });
    }

    if (!isValidObjectId(fileId)) {
      return res.status(400).json({ success: false, message: "Invalid file ID format" });
    }

    await streamFileService(fileId, res, "attachment");
  } catch (error) {
    console.error("[fileController] downloadFile error:", error);
    if (!res.headersSent) {
      return sendError(res, error);
    }
  }
};

// ─────────────────────────────────────────────
// GET /files/:id/view
// ─────────────────────────────────────────────

/**
 * View a file inline in the browser (PDF, image, etc.).
 * Authenticated + any logged-in HR user can view.
 * Streams directly from GridFS.
 */
const viewFile = async (req, res) => {
  try {
    const fileId = req.params.id || req.params.fileId;

    if (!fileId) {
      return res.status(400).json({ success: false, message: "File ID is required" });
    }

    if (!isValidObjectId(fileId)) {
      return res.status(400).json({ success: false, message: "Invalid file ID format" });
    }

    await streamFileService(fileId, res, "inline");
  } catch (error) {
    console.error("[fileController] viewFile error:", error);
    if (!res.headersSent) {
      return sendError(res, error);
    }
  }
};

// ─────────────────────────────────────────────
// DELETE /files/:id
// ─────────────────────────────────────────────

/**
 * Delete a file: removes from GridFS first, then deletes MongoFile metadata.
 */
const deleteFile = async (req, res) => {
  try {
    const fileId = req.params.id || req.params.fileId;

    if (!fileId) {
      return res.status(400).json({ success: false, message: "File ID is required" });
    }

    if (!isValidObjectId(fileId)) {
      return res.status(400).json({ success: false, message: "Invalid file ID format" });
    }

    await deleteFileService(fileId, req.user._id.toString());

    return res.json({ success: true, message: "File deleted successfully" });
  } catch (error) {
    console.error("[fileController] deleteFile error:", error);
    return sendError(res, error);
  }
};

// ─────────────────────────────────────────────
// GET /files/:id
// ─────────────────────────────────────────────

/**
 * Get metadata for a single file (no binary data in response).
 */
const getFileDetails = async (req, res) => {
  try {
    const fileId = req.params.id || req.params.fileId;

    if (!fileId) {
      return res.status(400).json({ success: false, message: "File ID is required" });
    }

    const data = await getFileMetadataService(fileId);
    return res.json({ success: true, data });
  } catch (error) {
    console.error("[fileController] getFileDetails error:", error);
    return sendError(res, error);
  }
};

// ─────────────────────────────────────────────
// GET /files/my-files
// ─────────────────────────────────────────────

/**
 * List files uploaded by the currently authenticated user.
 */
const listUserFiles = async (req, res) => {
  try {
    const { category, limit, skip } = req.query;

    const result = await listUserFilesService(req.user._id, {
      category,
      limit: limit ? parseInt(limit, 10) : 50,
      skip: skip ? parseInt(skip, 10) : 0,
    });

    return res.json({
      success: true,
      data: result.files,
      pagination: result.pagination,
    });
  } catch (error) {
    console.error("[fileController] listUserFiles error:", error);
    return sendError(res, error);
  }
};

// ─────────────────────────────────────────────
// GET /files/all-files  (HR Admin / System Admin only)
// ─────────────────────────────────────────────

/**
 * List all files across all users. Protected by authorizeHRAdmin middleware
 * in the route layer.
 */
const listAllFiles = async (req, res) => {
  try {
    const { category, uploadedBy, limit, skip } = req.query;

    const result = await listAllFilesService({
      category,
      uploadedBy,
      limit: limit ? parseInt(limit, 10) : 50,
      skip: skip ? parseInt(skip, 10) : 0,
    });

    return res.json({
      success: true,
      data: result.files,
      pagination: result.pagination,
    });
  } catch (error) {
    console.error("[fileController] listAllFiles error:", error);
    return sendError(res, error);
  }
};

// ─────────────────────────────────────────────
// GET /files/statistics
// ─────────────────────────────────────────────

/**
 * Aggregate file statistics for the authenticated user.
 */
const getFileStatistics = async (req, res) => {
  try {
    const stats = await getFileStatisticsService(req.user._id.toString());
    return res.json({ success: true, data: stats });
  } catch (error) {
    console.error("[fileController] getFileStatistics error:", error);
    return sendError(res, error);
  }
};

// ─────────────────────────────────────────────
// Exports
// ─────────────────────────────────────────────

module.exports = {
  uploadFile,
  downloadFile,
  viewFile,
  deleteFile,
  getFileDetails,
  listUserFiles,
  listAllFiles,
  getFileStatistics,
};
