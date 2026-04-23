const mongoose = require("mongoose");
const Note = require("../models/Note");
const Notification = require("../models/Notification");
const User = require("../models/User");

// Send a new note
exports.sendNote = async (req, res) => {
  try {
    const { recipientId, content, parentNoteId } = req.body;
    const senderId = req.user.id;

    if (!recipientId || !content) {
      return res.status(400).json({ success: false, message: "Recipient and content are required" });
    }

    const recipient = await User.findById(recipientId);
    if (!recipient) {
      return res.status(404).json({ success: false, message: "Recipient not found" });
    }

    const note = new Note({
      sender: senderId,
      recipient: recipientId,
      content,
      parentNote: parentNoteId || null
    });

    await note.save();

    // Create notification for recipient
    const sender = await User.findById(senderId);
    await Notification.create({
      user: recipientId,
      message: `You received a new note from ${sender.employeeName}`,
      type: "NoteReceived",
      relatedNote: note._id
    });

    res.status(201).json({ success: true, data: note });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Get notes received by current user
exports.getMyNotes = async (req, res) => {
  try {
    const notes = await Note.find({ recipient: req.user.id })
      .populate("sender", "employeeName email")
      .sort({ createdAt: -1 });
    res.json({ success: true, data: notes });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Get a single note with details
exports.getNoteById = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid note ID format" });
    }

    const note = await Note.findById(req.params.id)
      .populate("sender", "employeeName email")
      .populate("recipient", "employeeName email")
      .populate("actionBy", "employeeName");
    
    if (!note) {
      return res.status(404).json({ success: false, message: "Note not found" });
    }

    res.json({ success: true, data: note });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Handle note action (Approve/Decline/Forward)
exports.handleNoteAction = async (req, res) => {
  try {
    const { action, reason, forwardToId } = req.body;
    const noteId = req.params.id;
    const userId = req.user.id;

    if (!mongoose.Types.ObjectId.isValid(noteId)) {
      return res.status(400).json({ success: false, message: "Invalid note ID format" });
    }

    const note = await Note.findById(noteId);
    if (!note) {
      return res.status(404).json({ success: false, message: "Note not found" });
    }

    if (note.recipient.toString() !== userId) {
      return res.status(403).json({ success: false, message: "Not authorized to act on this note" });
    }

    if (action === "Forward") {
      if (!forwardToId) {
        return res.status(400).json({ success: false, message: "Forward recipient is required" });
      }
      
      note.status = "Forwarded";
      note.actionReason = reason;
      note.actionBy = userId;
      await note.save();

      // Create a new note for the forward recipient
      const newNote = new Note({
        sender: userId,
        recipient: forwardToId,
        content: `[Forwarded] ${note.content}`,
        parentNote: note._id
      });
      await newNote.save();

      // Notify original sender
      await Notification.create({
        user: note.sender,
        message: `Your note was forwarded by ${req.user.employeeName}`,
        type: "NoteStatusUpdate",
        relatedNote: note._id
      });

      // Notify forward recipient
      await Notification.create({
        user: forwardToId,
        message: `You received a forwarded note from ${req.user.employeeName}`,
        type: "NoteReceived",
        relatedNote: newNote._id
      });

      return res.json({ success: true, message: "Note forwarded successfully" });
    }

    // Approve or Decline
    note.status = action;
    note.actionReason = reason;
    note.actionBy = userId;
    await note.save();

    // Notify sender
    await Notification.create({
      user: note.sender,
      message: `Your note was ${action.toLowerCase()} by ${req.user.employeeName}`,
      type: "NoteStatusUpdate",
      relatedNote: note._id
    });

    res.json({ success: true, message: `Note ${action.toLowerCase()}ed successfully` });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Search users for the "To" field
exports.searchUsers = async (req, res) => {
  try {
    const { q } = req.query;
    if (!q) return res.json({ success: true, data: [] });

    const users = await User.find({
      $or: [
        { employeeName: { $regex: q, $options: "i" } },
        { email: { $regex: q, $options: "i" } }
      ],
      isActive: true
    }).select("employeeName email").limit(10);

    res.json({ success: true, data: users });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
