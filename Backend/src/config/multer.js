const multer = require("multer");
const path = require("path");
const crypto = require("crypto");
const MongoFile = require("../models/MongoFile");

// ===========================
// FILE UPLOAD CONFIGURATION
// ===========================

// Allowed file types with MIME type validation
const ALLOWED_FILE_TYPES = {
  pdf: { mimeType: "application/pdf", ext: ".pdf" },
  doc: { mimeType: "application/msword", ext: ".doc" },
  docx: {
    mimeType:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ext: ".docx",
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

// Configuration constants
const CONFIG = {
  MAX_FILE_SIZE: 10 * 1024 * 1024, // 10MB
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

// ===========================
// MEMORY STORAGE (NO DISK)
// ===========================

const storage = multer.memoryStorage();

// ===========================
// FILE FILTER VALIDATION
// ===========================

const fileFilter = (req, file, cb) => {
  try {
    // 1. Check file extension
    const fileExt = path.extname(file.originalname).toLowerCase().slice(1);

    if (!CONFIG.ALLOWED_EXTENSIONS.includes(fileExt)) {
      return cb(
        new Error(
          `Invalid file type. Allowed: ${CONFIG.ALLOWED_EXTENSIONS.join(", ")}`
        )
      );
    }

    // 2. Check MIME type
    const allowedMimes = ALLOWED_FILE_TYPES[fileExt];
    if (allowedMimes) {
      if (typeof allowedMimes.mimeType === "string") {
        if (file.mimetype !== allowedMimes.mimeType) {
          return cb(new Error("Invalid file MIME type"));
        }
      } else if (Array.isArray(allowedMimes.mimeType)) {
        if (!allowedMimes.mimeType.includes(file.mimetype)) {
          return cb(new Error("Invalid file MIME type"));
        }
      }
    }

    // 3. Check filename safety (prevent path traversal)
    if (
      file.originalname.includes("..") ||
      file.originalname.includes("/") ||
      file.originalname.includes("\\")
    ) {
      return cb(new Error("Invalid filename: Path traversal detected"));
    }

    // 4. Check for suspicious file content patterns
    if (
      file.originalname.match(/\.(exe|bat|cmd|sh|py|rb|jsp|asp|php)$/i)
    ) {
      return cb(new Error("Executable files are not allowed"));
    }

    // Accept the file
    cb(null, true);
  } catch (error) {
    cb(error);
  }
};

// ===========================
// MULTER INSTANCE
// ===========================

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: CONFIG.MAX_FILE_SIZE,
    files: 1,
  },
});

// ===========================
// HELPER: Save file buffer to MongoDB
// ===========================

/**
 * Save an uploaded file (from req.file or req.files) to MongoDB
 * @param {Object} file - multer file object with .buffer, .originalname, .mimetype, .size
 * @param {Object} options - { category, uploadedBy, relatedEntityType, relatedEntityId, metadata }
 * @returns {Promise<MongoFile>} saved document
 */
const saveFileToMongo = async (file, options = {}) => {
  if (!file || !file.buffer) {
    throw new Error("No file buffer provided");
  }

  const doc = new MongoFile({
    originalName: file.originalname,
    mimeType: file.mimetype,
    size: file.size,
    data: file.buffer,
    category: options.category || "other",
    uploadedBy: options.uploadedBy || null,
    relatedEntityType: options.relatedEntityType || "Other",
    relatedEntityId: options.relatedEntityId || null,
    metadata: options.metadata || {},
  });

  return doc.save();
};

/**
 * Get a file from MongoDB by its _id
 * @param {string} fileId - MongoDB _id
 * @returns {Promise<MongoFile|null>}
 */
const getFileFromMongo = async (fileId) => {
  return MongoFile.findById(fileId);
};

/**
 * Delete a file from MongoDB by its _id
 * @param {string} fileId - MongoDB _id
 * @returns {Promise}
 */
const deleteFileFromMongo = async (fileId) => {
  return MongoFile.findByIdAndDelete(fileId);
};

// ===========================
// HELPER FUNCTIONS
// ===========================

/**
 * Calculate SHA256 hash of file buffer
 */
const calculateFileHash = (buffer) => {
  return crypto.createHash("sha256").update(buffer).digest("hex");
};

/**
 * Validate uploaded file
 */
const validateUploadedFile = (file) => {
  const errors = [];

  if (!file) {
    errors.push("No file uploaded");
    return errors;
  }

  if (!file.buffer && !file.path) {
    errors.push("No file data");
  }

  if (file.size === 0) {
    errors.push("File size is 0 bytes");
  }

  if (file.size > CONFIG.MAX_FILE_SIZE) {
    errors.push(
      `File size exceeds ${CONFIG.MAX_FILE_SIZE / (1024 * 1024)}MB limit`
    );
  }

  return errors;
};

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
