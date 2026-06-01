const mongoose = require("mongoose");

const AttachmentSchema = new mongoose.Schema({
  originalName: { type: String, required: true },
  storedName: { type: String, required: true },
  mimeType: { type: String, required: true },
  size: { type: Number, required: true },
  path: { type: String, required: true },
});

const NoteSchema = new mongoose.Schema(
  {
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    subject: {
      type: String,
      default: "",
      trim: true,
    },
    content: {
      type: String,
      required: true,
      trim: true,
    },
    attachments: [AttachmentSchema],
    status: {
      type: String,
      enum: ["Pending", "Approved", "Declined", "Forwarded"],
      default: "Pending",
    },
    actionReason: {
      type: String,
      default: "",
    },
    actionBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    parentNote: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Note",
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Note", NoteSchema);
