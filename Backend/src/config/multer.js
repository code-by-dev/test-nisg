const multer = require("multer");
const path = require("path");
const fs = require("fs");
const { v4: uuidv4 } = require("uuid");
const crypto = require("crypto");

// ===========================
// FILE UPLOAD CONFIGURATION
// ===========================

const uploadDir = path.join(__dirname, "..", "..", "uploads");

// Allowed file types with MIME type validation
const ALLOWED_FILE_TYPES = {
  pdf: { mimeType: "application/pdf", ext: ".pdf" },
  doc: { mimeType: "application/msword", ext: ".doc" },
  docx: {
    mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ext: ".docx"
  },
  jpg: { mimeType: ["image/jpeg"], ext: ".jpg" },
  jpeg: { mimeType: ["image/jpeg"], ext: ".jpeg" },
  png: { mimeType: "image/png", ext: ".png" }
};

// Configuration constants
const CONFIG = {
  MAX_FILE_SIZE: 5 * 1024 * 1024, // 5MB
  ALLOWED_EXTENSIONS: Object.keys(ALLOWED_FILE_TYPES),
  CATEGORIES: ["resume", "profile", "work_order", "offer_letter", "project_document", "onboarding", "other"]
};

// ===========================
// STORAGE CONFIGURATION
// ===========================

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    try {
      // Get category from request
      const category = req.body.category || "other";
      
      // Validate category
      if (!CONFIG.CATEGORIES.includes(category.toLowerCase())) {
        return cb(new Error("Invalid file category"));
      }
      
      // Create category directory
      const categoryDir = path.join(uploadDir, category.toLowerCase());
      
      // Ensure directory exists
      if (!fs.existsSync(categoryDir)) {
        fs.mkdirSync(categoryDir, { recursive: true });
      }
      
      cb(null, categoryDir);
    } catch (error) {
      cb(error);
    }
  },
  
  filename: (req, file, cb) => {
    try {
      // Generate UUID and timestamp
      const uuid = uuidv4();
      const timestamp = Date.now();
      
      // Get file extension
      const fileExt = path.extname(file.originalname).toLowerCase();
      
      // Create secure filename: UUID_TIMESTAMP.ext
      const filename = `${uuid}_${timestamp}${fileExt}`;
      
      cb(null, filename);
    } catch (error) {
      cb(error);
    }
  }
});

// ===========================
// FILE FILTER VALIDATION
// ===========================

const fileFilter = (req, file, cb) => {
  try {
    // 1. Check file extension
    const fileExt = path.extname(file.originalname).toLowerCase().slice(1);
    
    if (!CONFIG.ALLOWED_EXTENSIONS.includes(fileExt)) {
      return cb(
        new Error(`Invalid file type. Allowed: ${CONFIG.ALLOWED_EXTENSIONS.join(", ")}`)
      );
    }
    
    // 2. Check MIME type
    const allowedMimes = ALLOWED_FILE_TYPES[fileExt];
    if (typeof allowedMimes.mimeType === "string") {
      if (file.mimetype !== allowedMimes.mimeType) {
        return cb(new Error("Invalid file MIME type"));
      }
    } else if (Array.isArray(allowedMimes.mimeType)) {
      if (!allowedMimes.mimeType.includes(file.mimetype)) {
        return cb(new Error("Invalid file MIME type"));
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
    if (file.originalname.match(/\.(exe|bat|cmd|sh|py|rb|jsp|asp|php)$/i)) {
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
    files: 1
  }
});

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
 * Get file security info
 */
const getFileSecurityInfo = (file) => {
  return {
    originalName: file.originalname,
    size: file.size,
    mimetype: file.mimetype,
    encoding: file.encoding,
    extension: path.extname(file.originalname).toLowerCase()
  };
};

/**
 * Validate uploaded file
 */
const validateUploadedFile = (file) => {
  const errors = [];
  
  // Check file exists
  if (!file) {
    errors.push("No file uploaded");
    return errors;
  }
  
  // Check size
  if (file.size === 0) {
    errors.push("File size is 0 bytes");
  }
  
  if (file.size > CONFIG.MAX_FILE_SIZE) {
    errors.push(`File size exceeds ${CONFIG.MAX_FILE_SIZE / (1024 * 1024)}MB limit`);
  }
  
  return errors;
};

/**
 * Cleanup file on error
 */
const cleanupFile = (filepath) => {
  try {
    if (fs.existsSync(filepath)) {
      fs.unlinkSync(filepath);
    }
  } catch (error) {
    console.error("Error cleaning up file:", error);
  }
};

/**
 * Generate file metadata object
 */
const generateFileMetadata = (file, uploadedBy, uploadByEmail, uploadByName, uploadByRole, category, req) => {
  const fileExt = path.extname(file.originalname).toLowerCase().slice(1);
  
  return {
    fileId: uuidv4(),
    originalFileName: file.originalname,
    storedFileName: file.filename,
    fileType: fileExt,
    mimeType: file.mimetype,
    fileSize: file.size,
    filePath: path.relative(uploadDir, file.path),
    uploadedBy,
    uploadedByName,
    uploadedByEmail,
    uploadedByRole,
    category: category.toLowerCase() || "other",
    isPublic: false,
    allowedRoles: ["HR Admin", "HR User", "Admin"],
    allowedUsers: [],
    ipAddress: req.ip || req.connection.remoteAddress,
    userAgent: req.get("user-agent"),
    status: "active",
    scanStatus: "pending",
    virusScanned: false,
    notes: ""
  };
};

module.exports = {
  upload,
  CONFIG,
  ALLOWED_FILE_TYPES,
  calculateFileHash,
  getFileSecurityInfo,
  validateUploadedFile,
  cleanupFile,
  generateFileMetadata,
  uploadDir
};
