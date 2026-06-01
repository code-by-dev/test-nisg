const { v4: uuidv4 } = require("uuid");
const MongoFile = require("../models/MongoFile");
const FileUpload = require("../models/FileUpload");
const User = require("../models/User");
const {
  validateUploadedFile,
  calculateFileHash,
  CONFIG,
} = require("../config/multer");

// ===========================
// UPLOAD FILE → MongoDB
// ===========================

const uploadFile = async (req, res) => {
  try {
    const { category, relatedEntityType, relatedEntityId, allowedRoles, notes } =
      req.body;

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "No file uploaded",
      });
    }

    // Validate uploaded file
    const validationErrors = validateUploadedFile(req.file);
    if (validationErrors.length > 0) {
      return res.status(400).json({
        success: false,
        message: "File validation failed",
        errors: validationErrors,
      });
    }

    // Validate category
    if (category && !CONFIG.CATEGORIES.includes(category.toLowerCase())) {
      return res.status(400).json({
        success: false,
        message: `Invalid category. Allowed: ${CONFIG.CATEGORIES.join(", ")}`,
      });
    }

    // Get user details
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(401).json({
        success: false,
        message: "User not found",
      });
    }

    // Save file to MongoDB
    const mongoFile = new MongoFile({
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
      size: req.file.size,
      data: req.file.buffer,
      category: (category || "other").toLowerCase(),
      uploadedBy: user._id,
      relatedEntityType: relatedEntityType || "Other",
      relatedEntityId: relatedEntityId || null,
      metadata: {
        fileHash: calculateFileHash(req.file.buffer),
        uploadedByName: user.employeeName,
        uploadedByEmail: user.email,
        uploadedByRole: user.employeeType,
        ipAddress: req.ip || req.connection.remoteAddress,
        userAgent: req.get("user-agent"),
        notes: notes || "",
      },
    });

    const savedFile = await mongoFile.save();

    res.status(201).json({
      success: true,
      message: "File uploaded successfully",
      data: {
        fileId: savedFile._id,
        originalFileName: savedFile.originalName,
        fileType: savedFile.mimeType,
        fileSize: savedFile.size,
        fileSizeReadable: savedFile.sizeReadable,
        category: savedFile.category,
        status: "active",
        uploadedAt: savedFile.createdAt,
        _id: savedFile._id,
      },
    });
  } catch (error) {
    console.error("File upload error:", error);
    res.status(500).json({
      success: false,
      message: "File upload failed",
      error: error.message,
    });
  }
};

// ===========================
// DOWNLOAD FILE (attachment)
// ===========================

const downloadFile = async (req, res) => {
  try {
    const { fileId } = req.params;

    if (!fileId) {
      return res.status(400).json({
        success: false,
        message: "File ID is required",
      });
    }

    // Try MongoDB first
    const mongoFile = await MongoFile.findById(fileId);

    if (mongoFile) {
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${encodeURIComponent(mongoFile.originalName)}"`
      );
      res.setHeader("Content-Type", mongoFile.mimeType);
      res.setHeader("Content-Length", mongoFile.size);
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
      return res.send(mongoFile.data);
    }

    // Fallback: try old FileUpload system
    const oldFile = await FileUpload.findOne({
      $or: [{ fileId: fileId }, { _id: fileId }],
      status: { $ne: "deleted" },
    });

    if (!oldFile) {
      return res.status(404).json({
        success: false,
        message: "File not found",
      });
    }

    // Old disk-based file — try to serve from disk
    const fs = require("fs");
    const path = require("path");
    const diskPath = path.join(__dirname, "..", "..", "uploads", oldFile.filePath);

    if (fs.existsSync(diskPath)) {
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${encodeURIComponent(oldFile.originalFileName)}"`
      );
      res.setHeader("Content-Type", oldFile.mimeType);
      return res.sendFile(diskPath);
    }

    return res.status(404).json({
      success: false,
      message: "File not found on disk or in database",
    });
  } catch (error) {
    console.error("File download error:", error);
    if (!res.headersSent) {
      res.status(500).json({
        success: false,
        message: "Download failed",
        error: error.message,
      });
    }
  }
};

// ===========================
// VIEW FILE (inline in browser)
// ===========================

const viewFile = async (req, res) => {
  try {
    const { fileId } = req.params;

    if (!fileId) {
      return res.status(400).json({
        success: false,
        message: "File ID is required",
      });
    }

    const mongoFile = await MongoFile.findById(fileId);

    if (mongoFile) {
      // Inline disposition — opens in browser for PDFs, images, etc.
      res.setHeader(
        "Content-Disposition",
        `inline; filename="${encodeURIComponent(mongoFile.originalName)}"`
      );
      res.setHeader("Content-Type", mongoFile.mimeType);
      res.setHeader("Content-Length", mongoFile.size);
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "public, max-age=3600");
      return res.send(mongoFile.data);
    }

    // Fallback for old files on disk
    const fs = require("fs");
    const path = require("path");
    const oldFile = await FileUpload.findOne({
      $or: [{ fileId: fileId }, { _id: fileId }],
      status: { $ne: "deleted" },
    });

    if (oldFile) {
      const diskPath = path.join(__dirname, "..", "..", "uploads", oldFile.filePath);
      if (fs.existsSync(diskPath)) {
        res.setHeader("Content-Type", oldFile.mimeType);
        res.setHeader(
          "Content-Disposition",
          `inline; filename="${encodeURIComponent(oldFile.originalFileName)}"`
        );
        return res.sendFile(diskPath);
      }
    }

    return res.status(404).json({
      success: false,
      message: "File not found",
    });
  } catch (error) {
    console.error("File view error:", error);
    if (!res.headersSent) {
      res.status(500).json({
        success: false,
        message: "View failed",
        error: error.message,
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

    if (!fileId) {
      return res.status(400).json({
        success: false,
        message: "File ID is required",
      });
    }

    // Try MongoDB
    const mongoFile = await MongoFile.findById(fileId);
    if (mongoFile) {
      await MongoFile.findByIdAndDelete(fileId);
      return res.json({ success: true, message: "File deleted successfully" });
    }

    // Fallback: old system soft delete
    const oldFile = await FileUpload.findOne({
      $or: [{ fileId: fileId }, { _id: fileId }],
      status: { $ne: "deleted" },
    });

    if (!oldFile) {
      return res.status(404).json({
        success: false,
        message: "File not found or already deleted",
      });
    }

    oldFile.status = "deleted";
    oldFile.deletedAt = new Date();
    oldFile.deletedBy = req.user._id;
    await oldFile.save();

    res.json({ success: true, message: "File deleted successfully" });
  } catch (error) {
    console.error("File deletion error:", error);
    res.status(500).json({
      success: false,
      message: "File deletion failed",
      error: error.message,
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
        message: "File ID is required",
      });
    }

    // Try MongoDB first (exclude data field for performance)
    const mongoFile = await MongoFile.findById(fileId)
      .select("-data")
      .populate("uploadedBy", "employeeName email");

    if (mongoFile) {
      return res.json({
        success: true,
        data: {
          fileId: mongoFile._id,
          originalFileName: mongoFile.originalName,
          fileType: mongoFile.mimeType,
          fileSize: mongoFile.size,
          fileSizeReadable: mongoFile.sizeReadable,
          category: mongoFile.category,
          uploadedAt: mongoFile.createdAt,
          uploadedBy: mongoFile.uploadedBy?.employeeName || "Unknown",
          status: "active",
        },
      });
    }

    // Fallback
    const oldFile = await FileUpload.findOne({
      $or: [{ fileId: fileId }, { _id: fileId }],
      status: { $ne: "deleted" },
    });

    if (!oldFile) {
      return res.status(404).json({ success: false, message: "File not found" });
    }

    res.json({
      success: true,
      data: {
        fileId: oldFile.fileId,
        originalFileName: oldFile.originalFileName,
        fileType: oldFile.fileType,
        fileSize: oldFile.fileSize,
        category: oldFile.category,
        uploadedAt: oldFile.createdAt,
        uploadedBy: oldFile.uploadedByName,
        status: oldFile.status,
      },
    });
  } catch (error) {
    console.error("Get file details error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to retrieve file details",
      error: error.message,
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

    const query = { uploadedBy: userId };

    if (category && CONFIG.CATEGORIES.includes(category.toLowerCase())) {
      query.category = category.toLowerCase();
    }

    const files = await MongoFile.find(query)
      .select("-data")
      .sort({ createdAt: -1 })
      .limit(parseInt(limit))
      .skip(parseInt(skip));

    const total = await MongoFile.countDocuments(query);

    res.json({
      success: true,
      data: files.map((f) => ({
        fileId: f._id,
        originalFileName: f.originalName,
        mimeType: f.mimeType,
        fileSize: f.size,
        fileSizeReadable: f.sizeReadable,
        category: f.category,
        createdAt: f.createdAt,
      })),
      pagination: {
        total,
        limit: parseInt(limit),
        skip: parseInt(skip),
        pages: Math.ceil(total / parseInt(limit)),
      },
    });
  } catch (error) {
    console.error("List files error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to list files",
      error: error.message,
    });
  }
};

// ===========================
// LIST ALL FILES (HR ADMIN ONLY)
// ===========================

const listAllFiles = async (req, res) => {
  try {
    const { category, limit = 50, skip = 0, uploadedBy } = req.query;

    const query = {};

    if (category && CONFIG.CATEGORIES.includes(category.toLowerCase())) {
      query.category = category.toLowerCase();
    }

    if (uploadedBy) {
      query.uploadedBy = uploadedBy;
    }

    const files = await MongoFile.find(query)
      .select("-data")
      .populate("uploadedBy", "employeeName email")
      .sort({ createdAt: -1 })
      .limit(parseInt(limit))
      .skip(parseInt(skip));

    const total = await MongoFile.countDocuments(query);

    res.json({
      success: true,
      data: files.map((f) => ({
        fileId: f._id,
        originalFileName: f.originalName,
        mimeType: f.mimeType,
        fileSize: f.size,
        fileSizeReadable: f.sizeReadable,
        category: f.category,
        uploadedBy: f.uploadedBy,
        createdAt: f.createdAt,
      })),
      pagination: {
        total,
        limit: parseInt(limit),
        skip: parseInt(skip),
        pages: Math.ceil(total / parseInt(limit)),
      },
    });
  } catch (error) {
    console.error("List all files error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to list files",
      error: error.message,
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
      totalFiles: await MongoFile.countDocuments({ uploadedBy: userId }),
      byCategory: await MongoFile.aggregate([
        { $match: { uploadedBy: userId } },
        { $group: { _id: "$category", count: { $sum: 1 } } },
      ]),
      totalSize: await MongoFile.aggregate([
        { $match: { uploadedBy: userId } },
        { $group: { _id: null, total: { $sum: "$size" } } },
      ]),
      recentFiles: await MongoFile.find({ uploadedBy: userId })
        .select("-data")
        .sort({ createdAt: -1 })
        .limit(5),
    };

    res.json({ success: true, data: stats });
  } catch (error) {
    console.error("Get statistics error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to get statistics",
      error: error.message,
    });
  }
};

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
