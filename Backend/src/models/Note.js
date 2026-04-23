const mongoose = require("mongoose");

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
    content: {
      type: String,
      required: true,
      trim: true,
    },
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
