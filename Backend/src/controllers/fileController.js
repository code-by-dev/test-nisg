const fs = require("fs");
const path = require("path");
const { v4: uuidv4 } = require("uuid");
const FileUpload = require("../models/FileUpload");
const User = require("../models/User");
const {
  validateUploadedFile,
  cleanupFile,
  generateFileMetadata,
  calculateFileHash,
  uploadDir,
  CONFIG
} = require("../config/multer");

// ===========================
// UPLOAD FILE
// ===========================

const uploadFile = async (req, res) => {
  try {
    const { category, relatedEntityType, relatedEntityId, allowedRoles, notes } =
      req.body;

    // Validate file exists
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "No file uploaded"
      });
    }

    // Validate uploaded file
    const validationErrors = validateUploadedFile(req.file);
    if (validationErrors.length > 0) {
      cleanupFile(req.file.path);
      return res.status(400).json({
        success: false,
        message: "File validation failed",
        errors: validationErrors
      });
    }

    // Validate category
    if (category && !CONFIG.CATEGORIES.includes(category.toLowerCase())) {
      cleanupFile(req.file.path);
      return res.status(400).json({
        success: false,
        message: `Invalid category. Allowed: ${CONFIG.CATEGORIES.join(", ")}`
      });
    }

    // Get user details
    const user = await User.findById(req.user._id);
    if (!user) {
      cleanupFile(req.file.path);
      return res.status(401).json({
        success: false,
        message: "User not found"
      });
    }

    // Generate file metadata
    const fileMetadata = generateFileMetadata(
      req.file,
      user._id,
      user.email,
      user.employeeName,
      user.employeeType,
      category || "other",
      req
    );

    // Add optional fields
    if (relatedEntityType && relatedEntityId) {
      fileMetadata.relatedEntityType = relatedEntityType;
      fileMetadata.relatedEntityId = relatedEntityId;
    }

    // Set allowed roles if provided
    if (allowedRoles && Array.isArray(allowedRoles)) {
      fileMetadata.allowedRoles = allowedRoles;
    }

    // Add notes if provided
    if (notes) {
      fileMetadata.notes = notes;
    }

    // Calculate file hash for integrity verification
    const fileBuffer = fs.readFileSync(req.file.path);
    fileMetadata.fileHash = calculateFileHash(fileBuffer);

    // Create file upload record
    const fileUpload = new FileUpload(fileMetadata);
    const savedFile = await fileUpload.save();

    // Return success response
    res.status(201).json({
      success: true,
      message: "File uploaded successfully",
      data: {
        fileId: savedFile.fileId,
        originalFileName: savedFile.originalFileName,
        fileType: savedFile.fileType,
        fileSize: savedFile.fileSize,
        fileSizeReadable: savedFile.fileSizeReadable,
        category: savedFile.category,
        status: savedFile.status,
        uploadedAt: savedFile.createdAt,
        scanStatus: savedFile.scanStatus,
        _id: savedFile._id
      }
    });
  } catch (error) {
    // Cleanup file on error
    if (req.file) {
      cleanupFile(req.file.path);
    }

    console.error("File upload error:", error);
    res.status(500).json({
      success: false,
      message: "File upload failed",
      error: error.message
    });
  }
};

// ===========================
// DOWNLOAD FILE
// ===========================

const downloadFile = async (req, res) => {
  try {
    const { fileId } = req.params;

    // Validate fileId
    if (!fileId) {
      return res.status(400).json({
        success: false,
        message: "File ID is required"
      });
    }

    // Find file
    const fileUpload = await FileUpload.findActiveByFileId(fileId);

    if (!fileUpload) {
      return res.status(404).json({
        success: false,
        message: "File not found or deleted"
      });
    }

    // Check access permission
    if (!fileUpload.canAccess(req.user._id, req.userRole)) {
      return res.status(403).json({
        success: false,
        message: "Access denied to this file"
      });
    }

    // Check if file exists on disk
    const filePath = path.join(uploadDir, fileUpload.filePath);

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({
        success: false,
        message: "File not found on disk"
      });
    }

    // Verify file integrity if hash exists
    if (fileUpload.fileHash) {
      const fileBuffer = fs.readFileSync(filePath);
      const currentHash = calculateFileHash(fileBuffer);

      if (currentHash !== fileUpload.fileHash) {
        console.warn(`File integrity check failed for: ${fileId}`);
        return res.status(400).json({
          success: false,
          message: "File integrity check failed"
        });
      }
    }

    // Log download
    fileUpload.logAccess(
      req.user._id,
      req.user.employeeName,
      "download",
      req.ip
    );
    await fileUpload.save();

    // Set security headers
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${fileUpload.originalFileName}"`
    );
    res.setHeader("Content-Type", fileUpload.mimeType);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Security-Policy", "default-src 'none'");
    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");

    // Send file
    return res.sendFile(filePath, (err) => {
      if (err) {
        console.error("Download error:", err);
        if (!res.headersSent) {
          res.status(500).json({
            success: false,
            message: "Download failed"
          });
        }
      }
    });
  } catch (error) {
    console.error("File download error:", error);
    if (!res.headersSent) {
      res.status(500).json({
        success: false,
        message: "Download failed",
        error: error.message
      });
    }
  }
};

// ===========================
// DELETE FILE
// ===========================

const deleteFile = async (req, res) => {
  try {
    const { fileId } = req.params;

    // Validate fileId
    if (!fileId) {
      return res.status(400).json({
        success: false,
        message: "File ID is required"
      });
    }

    // Find file
    const fileUpload = await FileUpload.findActiveByFileId(fileId);

    if (!fileUpload) {
      return res.status(404).json({
        success: false,
        message: "File not found or already deleted"
      });
    }

    // Check permissions: owner or HR Admin
    const isOwner = fileUpload.uploadedBy.toString() === req.user._id.toString();
    const isAdmin =
      req.userRole === "HR Admin" ||
      req.userRole === "Admin" ||
      req.userRole === "System Admin";

    if (!isOwner && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: "Only file owner or HR Admin can delete this file"
      });
    }

    // Delete file from disk
    const filePath = path.join(uploadDir, fileUpload.filePath);

    try {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    } catch (diskError) {
      console.error("Error deleting file from disk:", diskError);
      return res.status(500).json({
        success: false,
        message: "Error deleting file from disk"
      });
    }

    // Update database (soft delete)
    fileUpload.status = "deleted";
    fileUpload.deletedAt = new Date();
    fileUpload.deletedBy = req.user._id;
    await fileUpload.save();

    res.json({
      success: true,
      message: "File deleted successfully"
    });
  } catch (error) {
    console.error("File deletion error:", error);
    res.status(500).json({
      success: false,
      message: "File deletion failed",
      error: error.message
    });
  }
};

// ===========================
// GET FILE DETAILS
// ===========================

const getFileDetails = async (req, res) => {
  try {
    const { fileId } = req.params;

    if (!fileId) {
      return res.status(400).json({
        success: false,
        message: "File ID is required"
      });
    }

    const fileUpload = await FileUpload.findActiveByFileId(fileId).populate(
      "uploadedBy",
      "employeeName email"
    );

    if (!fileUpload) {
      return res.status(404).json({
        success: false,
        message: "File not found"
      });
    }

    // Check access
    if (!fileUpload.canAccess(req.user._id, req.userRole)) {
      return res.status(403).json({
        success: false,
        message: "Access denied"
      });
    }

    res.json({
      success: true,
      data: {
        fileId: fileUpload.fileId,
        originalFileName: fileUpload.originalFileName,
        fileType: fileUpload.fileType,
        fileSize: fileUpload.fileSize,
        fileSizeReadable: fileUpload.fileSizeReadable,
        category: fileUpload.category,
        uploadedAt: fileUpload.createdAt,
        uploadedBy: fileUpload.uploadedByName,
        uploadedByEmail: fileUpload.uploadedByEmail,
        downloadCount: fileUpload.downloadCount,
        status: fileUpload.status,
        scanStatus: fileUpload.scanStatus,
        notes: fileUpload.notes
      }
    });
  } catch (error) {
    console.error("Get file details error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to retrieve file details",
      error: error.message
    });
  }
};

// ===========================
// LIST USER FILES
// ===========================

const listUserFiles = async (req, res) => {
  try {
    const { category, limit = 50, skip = 0 } = req.query;
    const userId = req.user._id;

    const query = {
      uploadedBy: userId,
      status: { $ne: "deleted" }
    };

    if (category && CONFIG.CATEGORIES.includes(category.toLowerCase())) {
      query.category = category.toLowerCase();
    }

    const files = await FileUpload.find(query)
      .select(
        "fileId originalFileName fileType fileSize fileSizeReadable category createdAt downloadCount status"
      )
      .sort({ createdAt: -1 })
      .limit(parseInt(limit))
      .skip(parseInt(skip));

    const total = await FileUpload.countDocuments(query);

    res.json({
      success: true,
      data: files,
      pagination: {
        total,
        limit: parseInt(limit),
        skip: parseInt(skip),
        pages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    console.error("List files error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to list files",
      error: error.message
    });
  }
};

// ===========================
// LIST ALL FILES (HR ADMIN ONLY)
// ===========================

const listAllFiles = async (req, res) => {
  try {
    const {
      category,
      status = "active",
      limit = 50,
      skip = 0,
      uploadedBy
    } = req.query;

    const query = {};

    if (status) {
      if (status === "all") {
        query.status = { $ne: "deleted" };
      } else {
        query.status = status;
      }
    }

    if (category && CONFIG.CATEGORIES.includes(category.toLowerCase())) {
      query.category = category.toLowerCase();
    }

    if (uploadedBy) {
      query.uploadedBy = uploadedBy;
    }

    const files = await FileUpload.find(query)
      .select(
        "fileId originalFileName fileType fileSize uploadedByName uploadedByEmail category createdAt downloadCount status scanStatus"
      )
      .populate("uploadedBy", "employeeName email")
      .sort({ createdAt: -1 })
      .limit(parseInt(limit))
      .skip(parseInt(skip));

    const total = await FileUpload.countDocuments(query);

    res.json({
      success: true,
      data: files,
      pagination: {
        total,
        limit: parseInt(limit),
        skip: parseInt(skip),
        pages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    console.error("List all files error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to list files",
      error: error.message
    });
  }
};

// ===========================
// GET FILE STATISTICS
// ===========================

const getFileStatistics = async (req, res) => {
  try {
    const userId = req.user._id;

    const stats = {
      totalFiles: await FileUpload.countDocuments({
        uploadedBy: userId,
        status: "active"
      }),
      byCategory: await FileUpload.aggregate([
        { $match: { uploadedBy: userId, status: "active" } },
        { $group: { _id: "$category", count: { $sum: 1 } } }
      ]),
      totalSize: await FileUpload.aggregate([
        {
          $match: { uploadedBy: userId, status: "active" }
        },
        { $group: { _id: null, total: { $sum: "$fileSize" } } }
      ]),
      totalDownloads: await FileUpload.aggregate([
        {
          $match: { uploadedBy: userId, status: "active" }
        },
        { $group: { _id: null, total: { $sum: "$downloadCount" } } }
      ]),
      recentFiles: await FileUpload.find({
        uploadedBy: userId,
        status: "active"
      })
        .select("fileId originalFileName createdAt")
        .sort({ createdAt: -1 })
        .limit(5)
    };

    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    console.error("Get statistics error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to get statistics",
      error: error.message
    });
  }
};

module.exports = {
  uploadFile,
  downloadFile,
  deleteFile,
  getFileDetails,
  listUserFiles,
  listAllFiles,
  getFileStatistics
};
