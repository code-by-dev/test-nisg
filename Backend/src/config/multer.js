/**
 * multer.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Multer configuration + upload helpers.
 *
 * Storage:
 *   memoryStorage() is kept so the file buffer is available in req.file.buffer
 *   for validation (hash, size) before being streamed into GridFS.
 *
 * saveFileToMongo():
 *   The public API is unchanged so that other controllers (onboarding, profile,
 *   etc.) that call saveFileToMongo() need NO code changes.
 *   Internally it now delegates to gridfsUtils + MongoFile metadata save
 *   instead of storing raw Buffer inside a MongoFile document.
 * ─────────────────────────────────────────────────────────────────────────────
 */

"use strict";

const multer = require("multer");
const path = require("path");
const crypto = require("crypto");
const mongoose = require("mongoose");
const MongoFile = require("../models/MongoFile");
const { saveBufferToGridFS } = require("../utils/gridfsUtils");

// ─────────────────────────────────────────────
// Allowed file types
// ─────────────────────────────────────────────

const ALLOWED_FILE_TYPES = {
  pdf: { mimeType: "application/pdf", ext: ".pdf" },
  doc: { mimeType: "application/msword", ext: ".doc" },
  docx: {
    mimeType:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ext: ".docx",
  },
  xlsx: {
    mimeType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ext: ".xlsx",
  },
  jpg: { mimeType: ["image/jpeg"], ext: ".jpg" },
  jpeg: { mimeType: ["image/jpeg"], ext: ".jpeg" },
  png: { mimeType: "image/png", ext: ".png" },
  psd: {
    mimeType: ["image/vnd.adobe.photoshop", "application/x-photoshop"],
    ext: ".psd",
  },
  zip: {
    mimeType: ["application/zip", "application/x-zip-compressed"],
    ext: ".zip",
  },
};

// ─────────────────────────────────────────────
// Configuration constants
// ─────────────────────────────────────────────

const CONFIG = {
  MAX_FILE_SIZE: 10 * 1024 * 1024, // 10 MB
  ALLOWED_EXTENSIONS: Object.keys(ALLOWED_FILE_TYPES),
  CATEGORIES: [
    "resume",
    "profile",
    "work_order",
    "offer_letter",
    "project_document",
    "onboarding",
    "invoice",
    "note_attachment",
    "other",
  ],
};

// ─────────────────────────────────────────────
// Memory storage — buffer available for GridFS streaming
// ─────────────────────────────────────────────

const storage = multer.memoryStorage();

// ─────────────────────────────────────────────
// File filter — extension + MIME + path safety
// ─────────────────────────────────────────────

const fileFilter = (req, file, cb) => {
  try {
    // 1. Extension check
    const fileExt = path.extname(file.originalname).toLowerCase().slice(1);
    if (!CONFIG.ALLOWED_EXTENSIONS.includes(fileExt)) {
      return cb(
        new Error(
          `Invalid file type. Allowed: ${CONFIG.ALLOWED_EXTENSIONS.join(", ")}`
        )
      );
    }

    // 2. MIME type check
    const allowed = ALLOWED_FILE_TYPES[fileExt];
    if (allowed) {
      const mimes = Array.isArray(allowed.mimeType)
        ? allowed.mimeType
        : [allowed.mimeType];
      if (!mimes.includes(file.mimetype)) {
        return cb(new Error("Invalid file MIME type"));
      }
    }

    // 3. Path traversal guard
    if (
      file.originalname.includes("..") ||
      file.originalname.includes("/") ||
      file.originalname.includes("\\")
    ) {
      return cb(new Error("Invalid filename: path traversal detected"));
    }

    // 4. Executable file guard
    if (/\.(exe|bat|cmd|sh|py|rb|jsp|asp|php)$/i.test(file.originalname)) {
      return cb(new Error("Executable files are not allowed"));
    }

    cb(null, true);
  } catch (error) {
    cb(error);
  }
};

// ─────────────────────────────────────────────
// Multer instance
// ─────────────────────────────────────────────

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: CONFIG.MAX_FILE_SIZE,
    files: 1,
  },
});

// ─────────────────────────────────────────────
// Helper: calculate file hash
// ─────────────────────────────────────────────

/**
 * Compute SHA-256 hash of a file buffer.
 * @param {Buffer} buffer
 * @returns {string} hex digest
 */
const calculateFileHash = (buffer) => {
  return crypto.createHash("sha256").update(buffer).digest("hex");
};

// ─────────────────────────────────────────────
// Helper: validate uploaded file
// ─────────────────────────────────────────────

/**
 * Run basic validation on a multer file object.
 * @param {Object} file - req.file
 * @returns {string[]} array of error messages (empty = valid)
 */
const validateUploadedFile = (file) => {
  const errors = [];

  if (!file) {
    errors.push("No file uploaded");
    return errors;
  }

  if (!file.buffer) {
    errors.push("No file data (buffer missing)");
  }

  if (file.size === 0) {
    errors.push("File size is 0 bytes");
  }

  if (file.size > CONFIG.MAX_FILE_SIZE) {
    errors.push(
      `File size exceeds the ${CONFIG.MAX_FILE_SIZE / (1024 * 1024)} MB limit`
    );
  }

  return errors;
};

// ─────────────────────────────────────────────
// saveFileToMongo — GridFS-backed (public API unchanged)
// ─────────────────────────────────────────────

/**
 * Save an uploaded file to MongoDB GridFS and persist a metadata document.
 *
 * The function signature is intentionally identical to the old version so
 * that every existing caller (onboarding, profile, etc.) works without
 * any changes.
 *
 * @param {Object} file        - multer file object with .buffer, .originalname, .mimetype, .size
 * @param {Object} [options]
 * @param {string}            [options.category]
 * @param {string|ObjectId}   [options.uploadedBy]
 * @param {string}            [options.relatedEntityType]
 * @param {string|ObjectId}   [options.relatedEntityId]
 * @param {Object}            [options.metadata]
 * @returns {Promise<import('../models/MongoFile')>} saved MongoFile document
 */
const saveFileToMongo = async (file, options = {}) => {
  if (!file || !file.buffer) {
    throw new Error("No file buffer provided");
  }

  const fileHash = calculateFileHash(file.buffer);

  const gridfsMetadata = {
    originalName: file.originalname,
    mimeType: file.mimetype,
    category: options.category || "other",
    uploadedBy: options.uploadedBy?.toString() || null,
    fileHash,
    ...(options.metadata || {}),
  };

  // Stream buffer into GridFS
  const gridfsId = await saveBufferToGridFS(
    file.buffer,
    file.originalname,
    gridfsMetadata
  );

  // Persist metadata document (no binary data)
  const doc = new MongoFile({
    originalName: file.originalname,
    mimeType: file.mimetype,
    size: file.size,
    gridfsId,
    category: options.category || "other",
    uploadedBy: options.uploadedBy || null,
    relatedEntityType: options.relatedEntityType || "Other",
    relatedEntityId: options.relatedEntityId || null,
    metadata: {
      fileHash,
      ...(options.metadata || {}),
    },
  });

  return doc.save();
};

// ─────────────────────────────────────────────
// getFileFromMongo — fetch metadata only (no binary)
// ─────────────────────────────────────────────

/**
 * Get a MongoFile metadata document by its _id.
 * Does NOT include binary data (gridfsId is just an ObjectId reference).
 *
 * @param {string} fileId
 * @returns {Promise<import('../models/MongoFile')|null>}
 */
const getFileFromMongo = async (fileId) => {
  return MongoFile.findById(fileId);
};

// ─────────────────────────────────────────────
// deleteFileFromMongo — delete metadata only
// (caller should delete GridFS file first via gridfsUtils.deleteFromGridFS)
// ─────────────────────────────────────────────

/**
 * Delete a MongoFile metadata document.
 * ⚠️  Always call gridfsUtils.deleteFromGridFS() BEFORE this function.
 *
 * @param {string} fileId
 * @returns {Promise}
 */
const deleteFileFromMongo = async (fileId) => {
  return MongoFile.findByIdAndDelete(fileId);
};

// ─────────────────────────────────────────────
// Exports
// ─────────────────────────────────────────────

module.exports = {
  upload,
  CONFIG,
  ALLOWED_FILE_TYPES,
  calculateFileHash,
  validateUploadedFile,
  saveFileToMongo,
  getFileFromMongo,
  deleteFileFromMongo,
};
