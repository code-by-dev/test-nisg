/**
 * fileService.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Business-logic service layer for all file operations.
 *
 * Responsibilities:
 *  - Validate files before storing
 *  - Orchestrate GridFS upload + MongoFile metadata save
 *  - Stream files from GridFS to an HTTP response (view / download)
 *  - Enforce delete order: GridFS first → then metadata doc
 *  - Provide list / detail queries that never touch GridFS binary data
 * ─────────────────────────────────────────────────────────────────────────────
 */

"use strict";

const mongoose = require("mongoose");
const crypto = require("crypto");
const MongoFile = require("../models/MongoFile");
const {
  saveBufferToGridFS,
  openDownloadStream,
  getGridFSFileInfo,
  deleteFromGridFS,
  toObjectId,
} = require("../utils/gridfsUtils");
const { CONFIG } = require("../config/multer");

// ─────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────

/**
 * Compute human-readable file size string.
 * @param {number} bytes
 * @returns {string}
 */
function humanSize(bytes) {
  if (!bytes || bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return (bytes / Math.pow(k, i)).toFixed(1) + " " + sizes[i];
}

/**
 * Validate that a MongoFile ObjectId string is syntactically valid.
 * @param {string} id
 * @returns {boolean}
 */
function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

/**
 * Build a structured file metadata object safe for JSON responses
 * (never contains binary data).
 * @param {import('../models/MongoFile')} doc
 * @returns {Object}
 */
function formatFileMeta(doc) {
  return {
    fileId: doc._id,
    originalFileName: doc.originalName,
    mimeType: doc.mimeType,
    fileSize: doc.size,
    fileSizeReadable: humanSize(doc.size),
    category: doc.category,
    relatedEntityType: doc.relatedEntityType,
    relatedEntityId: doc.relatedEntityId,
    uploadedAt: doc.createdAt,
    uploadedBy: doc.uploadedBy,
    gridfsId: doc.gridfsId,
    metadata: doc.metadata,
  };
}

// ─────────────────────────────────────────────
// 1. UPLOAD
// ─────────────────────────────────────────────

/**
 * Upload a file to GridFS and persist metadata to MongoFile.
 *
 * @param {Object} file     - multer file object (memoryStorage)
 * @param {Object} options
 * @param {string}  options.category
 * @param {Object}  options.uploadedBy       - User mongoose document
 * @param {string}  [options.relatedEntityType]
 * @param {string}  [options.relatedEntityId]
 * @param {string}  [options.notes]
 * @param {string}  [options.ipAddress]
 * @param {string}  [options.userAgent]
 * @returns {Promise<Object>} Saved MongoFile document
 */
async function uploadFileService(file, options = {}) {
  if (!file || !file.buffer) {
    const err = new Error("No file buffer provided");
    err.statusCode = 400;
    throw err;
  }

  if (file.size === 0) {
    const err = new Error("File is empty (0 bytes)");
    err.statusCode = 400;
    throw err;
  }

  if (file.size > CONFIG.MAX_FILE_SIZE) {
    const err = new Error(
      `File exceeds the ${CONFIG.MAX_FILE_SIZE / (1024 * 1024)} MB limit`
    );
    err.statusCode = 413;
    throw err;
  }

  const { uploadedBy, category = "other", relatedEntityType, relatedEntityId, notes, ipAddress, userAgent } = options;

  // Compute a SHA-256 hash for integrity tracking
  const fileHash = crypto.createHash("sha256").update(file.buffer).digest("hex");

  // Metadata stored inside the GridFS documents.files document
  const gridfsMetadata = {
    originalName: file.originalname,
    mimeType: file.mimetype,
    category,
    uploadedBy: uploadedBy?._id?.toString() || null,
    uploadedByName: uploadedBy?.employeeName || null,
    fileHash,
  };

  // 1. Stream buffer → GridFS ("documents" bucket)
  const gridfsId = await saveBufferToGridFS(
    file.buffer,
    file.originalname,
    gridfsMetadata
  );

  // 2. Save lightweight metadata document (NO binary data)
  const mongoFile = new MongoFile({
    originalName: file.originalname,
    mimeType: file.mimetype,
    size: file.size,
    gridfsId,                                        // ← reference to GridFS
    category: category.toLowerCase(),
    uploadedBy: uploadedBy?._id || null,
    relatedEntityType: relatedEntityType || "Other",
    relatedEntityId: relatedEntityId || null,
    metadata: {
      fileHash,
      uploadedByName: uploadedBy?.employeeName || "",
      uploadedByEmail: uploadedBy?.email || "",
      uploadedByRole: uploadedBy?.employeeType || "",
      ipAddress: ipAddress || "",
      userAgent: userAgent || "",
      notes: notes || "",
    },
  });

  const saved = await mongoFile.save();
  return saved;
}

// ─────────────────────────────────────────────
// 2. STREAM (view / download)
// ─────────────────────────────────────────────

/**
 * Stream a file from GridFS directly to the HTTP response.
 * Never loads the entire file into memory.
 *
 * @param {string}   fileId      - MongoFile metadata _id
 * @param {Object}   res         - Express response object
 * @param {'inline'|'attachment'} disposition
 * @returns {Promise<void>}
 */
async function streamFileService(fileId, res, disposition = "inline") {
  if (!isValidObjectId(fileId)) {
    const err = new Error("Invalid file ID format");
    err.statusCode = 400;
    throw err;
  }

  // Fetch metadata (never loads binary)
  const metaDoc = await MongoFile.findById(fileId).select("-__v").lean();

  if (!metaDoc) {
    const err = new Error("File not found");
    err.statusCode = 404;
    throw err;
  }

  if (!metaDoc.gridfsId) {
    // Legacy Buffer-based document — gracefully tell the caller
    const err = new Error(
      "This file was stored using the legacy Buffer method and has not been migrated to GridFS yet. " +
        "Run `node migrateToGridFS.js` to migrate it."
    );
    err.statusCode = 409;
    throw err;
  }

  // Confirm the GridFS file actually exists
  const gridfsInfo = await getGridFSFileInfo(metaDoc.gridfsId);
  if (!gridfsInfo) {
    const err = new Error("File binary not found in GridFS storage");
    err.statusCode = 404;
    throw err;
  }

  // Set response headers
  const dispositionHeader = `${disposition}; filename="${encodeURIComponent(metaDoc.originalName)}"`;
  res.setHeader("Content-Disposition", dispositionHeader);
  res.setHeader("Content-Type", metaDoc.mimeType);
  res.setHeader("Content-Length", metaDoc.size);
  res.setHeader("X-Content-Type-Options", "nosniff");

  if (disposition === "inline") {
    res.setHeader("Cache-Control", "public, max-age=3600");
  } else {
    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
  }

  // Open GridFS download stream and pipe to response
  const downloadStream = openDownloadStream(metaDoc.gridfsId);

  downloadStream.on("error", (err) => {
    console.error("[fileService] GridFS stream error:", err.message);
    if (!res.headersSent) {
      res.status(500).json({
        success: false,
        message: "Stream error while reading file from storage",
        error: err.message,
      });
    } else {
      res.destroy(); // Abort the response if headers already sent
    }
  });

  downloadStream.pipe(res);
}

// ─────────────────────────────────────────────
// 3. GET METADATA
// ─────────────────────────────────────────────

/**
 * Fetch metadata for a single file (no binary data).
 *
 * @param {string} fileId - MongoFile _id
 * @returns {Promise<Object>}
 */
async function getFileMetadataService(fileId) {
  if (!isValidObjectId(fileId)) {
    const err = new Error("Invalid file ID format");
    err.statusCode = 400;
    throw err;
  }

  const doc = await MongoFile.findById(fileId)
    .select("-__v")
    .populate("uploadedBy", "employeeName email employeeType")
    .lean();

  if (!doc) {
    const err = new Error("File not found");
    err.statusCode = 404;
    throw err;
  }

  return formatFileMeta(doc);
}

// ─────────────────────────────────────────────
// 4. LIST FILES
// ─────────────────────────────────────────────

/**
 * List files for the authenticated user (their uploads only).
 *
 * @param {string}  userId
 * @param {Object}  [queryParams]
 * @param {string}  [queryParams.category]
 * @param {number}  [queryParams.limit]
 * @param {number}  [queryParams.skip]
 * @returns {Promise<{files: Object[], total: number, pagination: Object}>}
 */
async function listUserFilesService(userId, queryParams = {}) {
  const { category, limit = 50, skip = 0 } = queryParams;

  const query = { uploadedBy: userId };

  if (category && CONFIG.CATEGORIES.includes(category.toLowerCase())) {
    query.category = category.toLowerCase();
  }

  const [files, total] = await Promise.all([
    MongoFile.find(query)
      .select("-__v")
      .sort({ createdAt: -1 })
      .limit(parseInt(limit, 10))
      .skip(parseInt(skip, 10))
      .lean(),
    MongoFile.countDocuments(query),
  ]);

  return {
    files: files.map(formatFileMeta),
    total,
    pagination: {
      total,
      limit: parseInt(limit, 10),
      skip: parseInt(skip, 10),
      pages: Math.ceil(total / parseInt(limit, 10)),
    },
  };
}

/**
 * List ALL files across all users (HR Admin / System Admin only).
 *
 * @param {Object}  [queryParams]
 * @param {string}  [queryParams.category]
 * @param {string}  [queryParams.uploadedBy]  - Filter by specific user ID
 * @param {number}  [queryParams.limit]
 * @param {number}  [queryParams.skip]
 * @returns {Promise<{files: Object[], total: number, pagination: Object}>}
 */
async function listAllFilesService(queryParams = {}) {
  const { category, uploadedBy, limit = 50, skip = 0 } = queryParams;

  const query = {};

  if (category && CONFIG.CATEGORIES.includes(category.toLowerCase())) {
    query.category = category.toLowerCase();
  }

  if (uploadedBy && isValidObjectId(uploadedBy)) {
    query.uploadedBy = uploadedBy;
  }

  const [files, total] = await Promise.all([
    MongoFile.find(query)
      .select("-__v")
      .populate("uploadedBy", "employeeName email employeeType")
      .sort({ createdAt: -1 })
      .limit(parseInt(limit, 10))
      .skip(parseInt(skip, 10))
      .lean(),
    MongoFile.countDocuments(query),
  ]);

  return {
    files: files.map(formatFileMeta),
    total,
    pagination: {
      total,
      limit: parseInt(limit, 10),
      skip: parseInt(skip, 10),
      pages: Math.ceil(total / parseInt(limit, 10)),
    },
  };
}

// ─────────────────────────────────────────────
// 5. DELETE
// ─────────────────────────────────────────────

/**
 * Delete a file: GridFS binary FIRST, then MongoFile metadata document.
 * This order guarantees there is never a metadata orphan pointing to a
 * non-existent GridFS file.
 *
 * @param {string} fileId     - MongoFile _id
 * @param {string} requesterId - User ID making the request (for audit)
 * @returns {Promise<void>}
 */
async function deleteFileService(fileId, requesterId) {
  if (!isValidObjectId(fileId)) {
    const err = new Error("Invalid file ID format");
    err.statusCode = 400;
    throw err;
  }

  const metaDoc = await MongoFile.findById(fileId).lean();

  if (!metaDoc) {
    const err = new Error("File not found or already deleted");
    err.statusCode = 404;
    throw err;
  }

  // Step 1: Delete from GridFS (binary + chunks)
  if (metaDoc.gridfsId) {
    await deleteFromGridFS(metaDoc.gridfsId);
  }
  // If no gridfsId (legacy un-migrated doc), skip GridFS deletion gracefully

  // Step 2: Delete MongoFile metadata document
  await MongoFile.findByIdAndDelete(fileId);
}

// ─────────────────────────────────────────────
// 6. STATISTICS
// ─────────────────────────────────────────────

/**
 * Aggregate file statistics for a given user.
 *
 * @param {string} userId
 * @returns {Promise<Object>}
 */
async function getFileStatisticsService(userId) {
  const userObjId = toObjectId(userId);

  const [totalFiles, byCategory, totalSizeResult, recentFiles] = await Promise.all([
    MongoFile.countDocuments({ uploadedBy: userObjId }),
    MongoFile.aggregate([
      { $match: { uploadedBy: userObjId } },
      { $group: { _id: "$category", count: { $sum: 1 }, totalSize: { $sum: "$size" } } },
      { $sort: { count: -1 } },
    ]),
    MongoFile.aggregate([
      { $match: { uploadedBy: userObjId } },
      { $group: { _id: null, total: { $sum: "$size" } } },
    ]),
    MongoFile.find({ uploadedBy: userObjId })
      .select("-__v")
      .sort({ createdAt: -1 })
      .limit(5)
      .lean(),
  ]);

  const totalSize = totalSizeResult[0]?.total || 0;

  return {
    totalFiles,
    totalSize,
    totalSizeReadable: humanSize(totalSize),
    byCategory,
    recentFiles: recentFiles.map(formatFileMeta),
  };
}

// ─────────────────────────────────────────────
// Exports
// ─────────────────────────────────────────────

module.exports = {
  uploadFileService,
  streamFileService,
  getFileMetadataService,
  listUserFilesService,
  listAllFilesService,
  deleteFileService,
  getFileStatisticsService,
  isValidObjectId,
  humanSize,
};
