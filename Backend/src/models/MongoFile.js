/**
 * MongoFile.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Metadata-only model for files stored in MongoDB GridFS.
 *
 * IMPORTANT: The `data: Buffer` field has been REMOVED.
 * Binary content is now stored in the GridFS "documents" bucket.
 * This document holds only lightweight metadata + a `gridfsId` reference
 * to the corresponding entry in `documents.files`.
 * ─────────────────────────────────────────────────────────────────────────────
 */

const mongoose = require("mongoose");

const MongoFileSchema = new mongoose.Schema(
  {
    // ── Core file info ───────────────────────────────────────────────────────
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

    // ── GridFS reference ─────────────────────────────────────────────────────
    // References the _id in the `documents.files` GridFS collection.
    // Old Buffer-based documents will have this as null until migrated.
    gridfsId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
      index: true,
    },

    // ── Classification ───────────────────────────────────────────────────────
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

    // ── Ownership ────────────────────────────────────────────────────────────
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      index: true,
    },

    // ── Entity link ──────────────────────────────────────────────────────────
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

    // ── Audit / Extra metadata ───────────────────────────────────────────────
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

// ── Compound indexes ─────────────────────────────────────────────────────────
MongoFileSchema.index({ category: 1, createdAt: -1 });
MongoFileSchema.index({ uploadedBy: 1, createdAt: -1 });
MongoFileSchema.index({ relatedEntityId: 1, relatedEntityType: 1 });

// ── Virtual: human-readable file size ────────────────────────────────────────
MongoFileSchema.virtual("sizeReadable").get(function () {
  const bytes = this.size;
  if (!bytes || bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return (bytes / Math.pow(k, i)).toFixed(1) + " " + sizes[i];
});

MongoFileSchema.set("toJSON", { virtuals: true });
MongoFileSchema.set("toObject", { virtuals: true });

module.exports = mongoose.model("MongoFile", MongoFileSchema);
