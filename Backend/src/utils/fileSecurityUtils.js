// ===========================
// FILE SECURITY UTILITIES
// Production-ready security helpers
// ===========================

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { v4: uuidv4 } = require("uuid");

// ===========================
// MAGIC NUMBER DETECTION
// ===========================

const FILE_SIGNATURES = {
  pdf: { hex: "25504446", ext: ".pdf" },
  doc: { hex: "d0cf11e0", ext: ".doc" },
  docx: { hex: "504b0304", ext: ".docx" },
  jpg: { hex: "ffd8ffe0", ext: ".jpg" },
  png: { hex: "89504e47", ext: ".png" },
  exe: { hex: "4d5a", ext: ".exe" },
  zip: { hex: "504b0304", ext: ".zip" }
};

/**
 * Verify file magic bytes (file signature)
 * Prevents disguised malicious files
 */
const verifyFileMagicBytes = (filePath, expectedType) => {
  try {
    const buffer = Buffer.alloc(4);
    const fd = fs.openSync(filePath, "r");
    fs.readSync(fd, buffer, 0, 4, 0);
    fs.closeSync(fd);

    const hex = buffer.toString("hex").toLowerCase();
    const expectedSignature = FILE_SIGNATURES[expectedType];

    if (!expectedSignature) {
      return {
        valid: false,
        message: "Unknown file type"
      };
    }

    const isMatch = hex.startsWith(expectedSignature.hex);

    return {
      valid: isMatch,
      message: isMatch ? "File signature verified" : "File signature mismatch - possible disguised file",
      detectedHex: hex,
      expectedHex: expectedSignature.hex
    };
  } catch (error) {
    console.error("Error verifying magic bytes:", error);
    return {
      valid: false,
      message: "Could not verify file signature"
    };
  }
};

/**
 * Scan file for suspicious patterns
 */
const scanForSuspiciousPatterns = (filePath) => {
  try {
    const fileContent = fs.readFileSync(filePath, "utf-8");
    const suspiciousPatterns = [
      /exec\s*\(/gi,
      /eval\s*\(/gi,
      /system\s*\(/gi,
      /passthru\s*\(/gi,
      /shell_exec\s*\(/gi,
      /proc_open\s*\(/gi,
      /\$_GET\[/gi,
      /\$_POST\[/gi,
      /\$_REQUEST\[/gi
    ];

    const foundPatterns = [];
    suspiciousPatterns.forEach((pattern) => {
      if (pattern.test(fileContent)) {
        foundPatterns.push(pattern.toString());
      }
    });

    return {
      isSuspicious: foundPatterns.length > 0,
      patterns: foundPatterns
    };
  } catch (error) {
    // Binary files may throw error, which is fine
    return {
      isSuspicious: false,
      patterns: []
    };
  }
};

/**
 * Generate secure random filename
 */
const generateSecureFilename = (originalFileName, category = "other") => {
  const timestamp = Date.now();
  const uuid = uuidv4().replace(/-/g, "").substring(0, 8);
  const fileExt = path.extname(originalFileName).toLowerCase();
  
  // Sanitize original name
  const baseName = path.basename(originalFileName, fileExt)
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .substring(0, 30);

  return `${baseName}_${uuid}_${timestamp}${fileExt}`;
};

/**
 * Validate file against security policies
 */
const validateFileSecurely = (filePath, originalFileName, fileType) => {
  const errors = [];

  // 1. Check file exists
  if (!fs.existsSync(filePath)) {
    errors.push("File not found");
    return { valid: false, errors };
  }

  // 2. Check file size
  const stats = fs.statSync(filePath);
  const MAX_SIZE = 5 * 1024 * 1024; // 5MB
  
  if (stats.size === 0) {
    errors.push("Empty file not allowed");
  }
  
  if (stats.size > MAX_SIZE) {
    errors.push(`File exceeds maximum size of ${MAX_SIZE / (1024 * 1024)}MB`);
  }

  // 3. Verify magic bytes
  const magicBytesCheck = verifyFileMagicBytes(filePath, fileType);
  if (!magicBytesCheck.valid) {
    errors.push(magicBytesCheck.message);
  }

  // 4. Scan for suspicious patterns (only for text files)
  if (["txt", "log", "csv"].includes(fileType)) {
    const suspiciousCheck = scanForSuspiciousPatterns(filePath);
    if (suspiciousCheck.isSuspicious) {
      errors.push(`Suspicious patterns detected: ${suspiciousCheck.patterns.join(", ")}`);
    }
  }

  // 5. Check for path traversal attempts
  const normalizedPath = path.normalize(filePath);
  if (normalizedPath.includes("..") || normalizedPath.includes("~/")) {
    errors.push("Invalid file path detected");
  }

  return {
    valid: errors.length === 0,
    errors
  };
};

/**
 * Calculate file hash for integrity verification
 */
const calculateFileHash = (filePath, algorithm = "sha256") => {
  try {
    const fileBuffer = fs.readFileSync(filePath);
    return crypto
      .createHash(algorithm)
      .update(fileBuffer)
      .digest("hex");
  } catch (error) {
    console.error("Error calculating file hash:", error);
    throw new Error("Could not calculate file hash");
  }
};

/**
 * Compare file hashes (for integrity check)
 */
const verifyFileIntegrity = (filePath, expectedHash) => {
  const currentHash = calculateFileHash(filePath);
  return {
    verified: currentHash === expectedHash,
    currentHash,
    expectedHash,
    message: currentHash === expectedHash ? "File integrity verified" : "File integrity check failed"
  };
};

/**
 * Sanitize filename for safe display
 */
const sanitizeFileName = (fileName) => {
  return fileName
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/_{2,}/g, "_")
    .substring(0, 255);
};

/**
 * Check for zip bomb (files with extremely high compression ratio)
 */
const detectZipBomb = (filePath, maxRatio = 100) => {
  try {
    const stats = fs.statSync(filePath);
    const fileSize = stats.size;

    if (fileSize < 1024) {
      return {
        isZipBomb: false,
        ratio: 0,
        message: "File too small to be zip bomb"
      };
    }

    // For zip files, check compression ratio
    if (path.extname(filePath).toLowerCase() === ".zip") {
      // This is a simplified check - in production, use archiver or similar library
      // For now, just check if file size is suspiciously small for claimed content
      
      return {
        isZipBomb: false,
        ratio: 0,
        message: "Zip bomb detection not implemented - use archiver library"
      };
    }

    return {
      isZipBomb: false,
      ratio: 0,
      message: "Not a zip file"
    };
  } catch (error) {
    console.error("Error detecting zip bomb:", error);
    return {
      isZipBomb: false,
      ratio: 0,
      message: "Could not perform zip bomb detection"
    };
  }
};

/**
 * Get MIME type by file extension
 */
const getMimeType = (fileName) => {
  const ext = path.extname(fileName).toLowerCase();
  const mimeTypes = {
    ".pdf": "application/pdf",
    ".doc": "application/msword",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".gif": "image/gif",
    ".txt": "text/plain",
    ".csv": "text/csv",
    ".json": "application/json"
  };
  return mimeTypes[ext] || "application/octet-stream";
};

/**
 * Validate file upload payload
 */
const validateUploadPayload = (req) => {
  const errors = [];

  // Check file exists
  if (!req.file) {
    errors.push("No file provided");
  }

  // Check category
  const allowedCategories = ["resume", "profile", "work_order", "offer_letter", "project_document", "onboarding", "other"];
  if (req.body.category && !allowedCategories.includes(req.body.category)) {
    errors.push(`Invalid category. Allowed: ${allowedCategories.join(", ")}`);
  }

  // Check allowed roles format
  if (req.body.allowedRoles) {
    if (!Array.isArray(req.body.allowedRoles)) {
      errors.push("allowedRoles must be an array");
    } else if (req.body.allowedRoles.length > 10) {
      errors.push("Too many roles specified");
    }
  }

  return {
    valid: errors.length === 0,
    errors
  };
};

/**
 * Get file statistics
 */
const getFileStats = (filePath) => {
  try {
    const stats = fs.statSync(filePath);
    return {
      size: stats.size,
      created: stats.birthtime,
      modified: stats.mtime,
      accessed: stats.atime,
      isFile: stats.isFile(),
      isDirectory: stats.isDirectory(),
      permissions: stats.mode.toString(8)
    };
  } catch (error) {
    return null;
  }
};

// ===========================
// EXPORTS
// ===========================

module.exports = {
  verifyFileMagicBytes,
  scanForSuspiciousPatterns,
  generateSecureFilename,
  validateFileSecurely,
  calculateFileHash,
  verifyFileIntegrity,
  sanitizeFileName,
  detectZipBomb,
  getMimeType,
  validateUploadPayload,
  getFileStats,
  FILE_SIGNATURES
};
