const mongoose = require("mongoose");

const MongoFileSchema = new mongoose.Schema(
  {
    originalName: {
      type: String,
      required: true,
      trim: true,
    },
    mimeType: {
      type: String,
      required: true,
    },
    size: {
      type: Number,
      required: true,
    },
    data: {
      type: Buffer,
      required: true,
    },
    category: {
      type: String,
      enum: [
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
      default: "other",
      index: true,
    },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      index: true,
    },
    relatedEntityType: {
      type: String,
      enum: [
        "User",
        "JobApplication",
        "OnboardingSubmission",
        "OfferLetter",
        "Project",
        "ProjectCode",
        "ProjectCodeRequest",
        "Invoice",
        "Note",
        "Other",
      ],
      default: "Other",
    },
    relatedEntityId: {
      type: mongoose.Schema.Types.ObjectId,
      index: true,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: true,
    collection: "mongofiles",
  }
);

// Indexes
MongoFileSchema.index({ category: 1, createdAt: -1 });
MongoFileSchema.index({ uploadedBy: 1, createdAt: -1 });
MongoFileSchema.index({ relatedEntityId: 1, relatedEntityType: 1 });

// Virtual: human-readable file size
MongoFileSchema.virtual("sizeReadable").get(function () {
  const bytes = this.size;
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return (bytes / Math.pow(k, i)).toFixed(1) + " " + sizes[i];
});

MongoFileSchema.set("toJSON", { virtuals: true });

module.exports = mongoose.model("MongoFile", MongoFileSchema);
