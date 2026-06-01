const mongoose = require("mongoose");

const FileUploadSchema = new mongoose.Schema(
  {
    // File identification
    fileId: { 
      type: String, 
      unique: true, 
      required: true, 
      index: true,
      description: "UUID for unique file identification"
    },
    originalFileName: { 
      type: String, 
      required: true, 
      trim: true,
      description: "Original name uploaded by user"
    },
    storedFileName: { 
      type: String, 
      required: true, 
      trim: true, 
      index: true,
      description: "Sanitized filename stored on disk (UUID + timestamp)"
    },
    
    // File properties
    fileType: { 
      type: String, 
      required: true, 
      enum: ["pdf", "doc", "docx", "jpg", "png"],
      lowercase: true,
      index: true
    },
    mimeType: { 
      type: String, 
      required: true,
      description: "MIME type (application/pdf, etc.)"
    },
    fileSize: { 
      type: Number, 
      required: true,
      description: "File size in bytes"
    },
    filePath: { 
      type: String, 
      required: true,
      description: "Relative path from uploads directory: category/storedFileName"
    },
    fileHash: {
      type: String,
      trim: true,
      description: "SHA256 hash of file for integrity verification"
    },
    
    // Upload metadata
    uploadedBy: { 
      type: mongoose.Schema.Types.ObjectId, 
      ref: "User", 
      required: true,
      index: true
    },
    uploadedByName: { 
      type: String, 
      trim: true 
    },
    uploadedByEmail: { 
      type: String, 
      lowercase: true 
    },
    uploadedByRole: {
      type: String,
      enum: ["HR", "Admin", "HR Admin", "HR User", "Manager", "System Admin"],
      default: "HR User"
    },
    
    // File categories
    category: { 
      type: String, 
      enum: ["resume", "profile", "work_order", "offer_letter", "project_document", "onboarding", "other"],
      default: "other",
      lowercase: true,
      index: true
    },
    
    // Related entity
    relatedEntityType: { 
      type: String, 
      enum: ["User", "JobApplication", "OnboardingSubmission", "OfferLetter", "Project"],
      default: "User"
    },
    relatedEntityId: { 
      type: mongoose.Schema.Types.ObjectId,
      index: true
    },
    
    // Access control
    isPublic: { 
      type: Boolean, 
      default: false,
      description: "If false, only allowed users/roles can access"
    },
    allowedRoles: { 
      type: [String], 
      default: ["HR Admin", "HR User", "Admin", "Manager"],
      description: "Roles with access to this file"
    },
    allowedUsers: { 
      type: [mongoose.Schema.Types.ObjectId], 
      ref: "User",
      default: [],
      description: "Specific users with access (if empty, all with role can access)"
    },
    
    // File security and scanning
    virusScanned: { 
      type: Boolean, 
      default: false,
      description: "Whether file has been scanned for malware"
    },
    scanStatus: { 
      type: String, 
      enum: ["pending", "scanning", "clean", "infected", "unknown"],
      default: "pending",
      index: true
    },
    scanDate: {
      type: Date,
      description: "When file was last scanned"
    },
    scanResult: {
      type: String,
      trim: true,
      description: "Details of scan result"
    },
    
    // Download tracking
    downloadCount: { 
      type: Number, 
      default: 0 
    },
    lastDownloadedAt: { 
      type: Date 
    },
    lastDownloadedBy: { 
      type: mongoose.Schema.Types.ObjectId, 
      ref: "User" 
    },
    downloadHistory: [{
      downloadedBy: mongoose.Schema.Types.ObjectId,
      downloadedAt: Date,
      ipAddress: String
    }],
    
    // Status and lifecycle
    status: { 
      type: String, 
      enum: ["active", "archived", "deleted", "quarantined"],
      default: "active", 
      index: true 
    },
    expiresAt: { 
      type: Date,
      description: "Auto-delete after this date (optional)"
    },
    deletedAt: {
      type: Date,
      description: "Soft delete timestamp"
    },
    deletedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      description: "User who deleted the file"
    },
    
    // Audit trail
    ipAddress: {
      type: String,
      description: "IP address of uploader"
    },
    userAgent: {
      type: String,
      description: "User agent of uploader"
    },
    accessLog: [{
      userId: mongoose.Schema.Types.ObjectId,
      userName: String,
      action: String,
      timestamp: Date,
      ipAddress: String
    }],
    updatedCount: {
      type: Number,
      default: 0,
      description: "Number of times file metadata was updated"
    },
    
    // Notes
    notes: {
      type: String,
      trim: true,
      maxlength: 1000
    }
  },
  { 
    timestamps: true,
    collection: "fileUploads"
  }
);

// Indexes for performance
FileUploadSchema.index({ uploadedBy: 1, createdAt: -1 });
FileUploadSchema.index({ category: 1, status: 1 });
FileUploadSchema.index({ relatedEntityId: 1, relatedEntityType: 1 });
FileUploadSchema.index({ status: 1, deletedAt: 1 });
FileUploadSchema.index({ uploadedBy: 1, status: 1, createdAt: -1 });

// TTL Index for automatic deletion of expired files
FileUploadSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// Methods
FileUploadSchema.methods.canAccess = function(userId, userRole) {
  // Public files accessible to all
  if (this.isPublic) return true;
  
  // Owner always has access
  if (this.uploadedBy.toString() === userId.toString()) return true;
  
  // Check role-based access
  if (this.allowedRoles && this.allowedRoles.includes(userRole)) {
    // If specific users are allowed, check if current user is in list
    if (this.allowedUsers && this.allowedUsers.length > 0) {
      return this.allowedUsers.some(id => id.toString() === userId.toString());
    }
    return true;
  }
  
  return false;
};

FileUploadSchema.methods.canBeAccessedBy = function(user, userRole) {
  if (!user) return false;
  
  // Owner can always access
  if (this.uploadedBy.toString() === user._id.toString()) return true;
  
  // Public files accessible to allowed roles
  if (this.isPublic && this.allowedRoles.includes(userRole)) return true;
  
  // Allowed users
  if (this.allowedUsers.some(id => id.toString() === user._id.toString())) return true;
  
  // HR Admin can access everything
  if (userRole === "HR Admin" || userRole === "Admin" || userRole === "System Admin") return true;
  
  return false;
};

FileUploadSchema.methods.logAccess = function(userId, userName, action, ipAddress) {
  this.accessLog = this.accessLog || [];
  this.accessLog.push({
    userId,
    userName,
    action,
    timestamp: new Date(),
    ipAddress
  });
  
  if (action === "download") {
    this.downloadCount += 1;
    this.lastDownloadedAt = new Date();
    this.lastDownloadedBy = userId;
  }
};

FileUploadSchema.methods.recordDownload = function(userId, ipAddress) {
  this.downloadCount += 1;
  this.lastDownloadedAt = new Date();
  this.lastDownloadedBy = userId;
  
  if (this.downloadHistory) {
    this.downloadHistory.push({
      downloadedBy: userId,
      downloadedAt: new Date(),
      ipAddress: ipAddress
    });
  }
  
  return this.save();
};

FileUploadSchema.methods.getSummary = function() {
  return {
    fileId: this.fileId,
    originalFileName: this.originalFileName,
    fileType: this.fileType,
    fileSize: this.fileSize,
    fileSizeReadable: this.fileSizeReadable,
    category: this.category,
    uploadedAt: this.createdAt,
    uploadedBy: this.uploadedByName,
    downloadCount: this.downloadCount,
    status: this.status
  };
};

// Static methods
FileUploadSchema.statics.findActiveByFileId = function(fileId) {
  return this.findOne({ fileId, status: { $ne: "deleted" } });
};

FileUploadSchema.statics.findByUser = function(userId, options = {}) {
  const query = { uploadedBy: userId, status: { $ne: "deleted" } };
  
  if (options.category) {
    query.category = options.category;
  }
  
  return this.find(query)
    .sort({ createdAt: -1 })
    .limit(options.limit || 50)
    .skip(options.skip || 0);
};

FileUploadSchema.statics.findExpired = function() {
  return this.find({
    expiresAt: { $lt: new Date() },
    status: { $ne: "deleted" }
  });
};

// Virtual for file size in human readable format
FileUploadSchema.virtual("fileSizeReadable").get(function() {
  const bytes = this.fileSize;
  if (bytes === 0) return "0 Bytes";
  const k = 1024;
  const sizes = ["Bytes", "KB", "MB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + " " + sizes[i];
});

// Virtual for file age in days
FileUploadSchema.virtual("ageInDays").get(function() {
  const now = new Date();
  const uploadDate = new Date(this.createdAt);
  const diffTime = Math.abs(now - uploadDate);
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
});

// Ensure virtuals are included in JSON
FileUploadSchema.set("toJSON", { virtuals: true });

module.exports = mongoose.model("FileUpload", FileUploadSchema);
