const mongoose = require("mongoose");
const multer = require("multer");
const Note = require("../models/Note");
const Notification = require("../models/Notification");
const User = require("../models/User");
const MongoFile = require("../models/MongoFile");
const { saveFileToMongo } = require("../config/multer");

// ── Multer config — memory storage (no disk) ──
const storage = multer.memoryStorage();

const fileFilter = (_req, file, cb) => {
  const allowed = [
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "image/png",
  ];
  if (allowed.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error("Invalid file type. Only PDF, Word, and PNG files are allowed."), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 5 * 1024 * 1024, files: 5 },
});

exports.uploadMiddleware = upload.array("attachments", 5);

// ── Send a new note (with optional attachments) ──
exports.sendNote = async (req, res) => {
  try {
    const { recipientId, content, parentNoteId, subject } = req.body;
    const senderId = req.user.id;

    if (!recipientId || !content) {
      return res.status(400).json({ success: false, message: "Recipient and content are required" });
    }

    const recipient = await User.findById(recipientId);
    if (!recipient) return res.status(404).json({ success: false, message: "Recipient not found" });

    // Save attachments to MongoDB
    const attachments = [];
    if (req.files && req.files.length > 0) {
      for (const file of req.files) {
        const saved = await saveFileToMongo(file, {
          category: "note_attachment",
          uploadedBy: senderId,
          relatedEntityType: "Note",
        });
        attachments.push({
          originalName: file.originalname,
          storedName: saved._id.toString(),
          mimeType: file.mimetype,
          size: file.size,
          path: `mongofile:${saved._id}`,
        });
      }
    }

    const note = new Note({
      sender: senderId,
      recipient: recipientId,
      subject: subject || "",
      content,
      attachments,
      parentNote: parentNoteId || null,
    });

    await note.save();

    const sender = await User.findById(senderId);
    await Notification.create({
      user: recipientId,
      message: `You received a new note from ${sender.employeeName}`,
      type: "NoteReceived",
      relatedNote: note._id,
    });

    res.status(201).json({ success: true, data: note });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ── Get notes received by current user ──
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

// ── Get a single note with details ──
exports.getNoteById = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid note ID format" });
    }
    const note = await Note.findById(req.params.id)
      .populate("sender", "employeeName email")
      .populate("recipient", "employeeName email")
      .populate("actionBy", "employeeName");
    if (!note) return res.status(404).json({ success: false, message: "Note not found" });
    res.json({ success: true, data: note });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ── Get full thread for a note ──
exports.getThread = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid note ID" });
    }
    let currentNote = await Note.findById(req.params.id);
    if (!currentNote) return res.status(404).json({ success: false, message: "Note not found" });

    let rootId = currentNote._id;
    let visited = new Set([rootId.toString()]);
    while (currentNote.parentNote) {
      const parentId = currentNote.parentNote.toString();
      if (visited.has(parentId)) break;
      visited.add(parentId);
      const parent = await Note.findById(currentNote.parentNote);
      if (!parent) break;
      rootId = parent._id;
      currentNote = parent;
    }

    const threadNotes = [];
    const queue = [rootId];
    const seen = new Set([rootId.toString()]);

    while (queue.length > 0) {
      const id = queue.shift();
      const note = await Note.findById(id)
        .populate("sender", "employeeName email")
        .populate("recipient", "employeeName email")
        .populate("actionBy", "employeeName");
      if (note) {
        threadNotes.push(note);
        const children = await Note.find({ parentNote: id }).select("_id");
        for (const child of children) {
          if (!seen.has(child._id.toString())) {
            seen.add(child._id.toString());
            queue.push(child._id);
          }
        }
      }
    }

    threadNotes.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
    res.json({ success: true, thread: threadNotes, rootId });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ── Download attachment from MongoDB ──
exports.downloadAttachment = async (req, res) => {
  try {
    const { id, attachmentId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid note ID" });
    }
    const note = await Note.findById(id);
    if (!note) return res.status(404).json({ success: false, message: "Note not found" });

    const attachment = note.attachments.id(attachmentId);
    if (!attachment) return res.status(404).json({ success: false, message: "Attachment not found" });

    // Fetch from MongoDB
    if (attachment.path && attachment.path.startsWith("mongofile:")) {
      const mongoId = attachment.path.replace("mongofile:", "");
      const mongoFile = await MongoFile.findById(mongoId);
      if (!mongoFile) return res.status(404).json({ success: false, message: "File not found in database" });

      res.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(attachment.originalName)}"`);
      res.setHeader("Content-Type", mongoFile.mimeType);
      res.setHeader("Content-Length", mongoFile.size);
      return res.send(mongoFile.data);
    }

    // Backward compat: disk path
    const fs = require("fs");
    const filePath = attachment.path;
    if (filePath && fs.existsSync(filePath)) {
      res.setHeader("Content-Disposition", `attachment; filename="${attachment.originalName}"`);
      res.setHeader("Content-Type", attachment.mimeType);
      return fs.createReadStream(filePath).pipe(res);
    }

    return res.status(404).json({ success: false, message: "File not found" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ── Handle note action (Approve/Decline/Forward) ──
exports.handleNoteAction = async (req, res) => {
  try {
    const { action, reason, forwardToId } = req.body;
    const noteId = req.params.id;
    const userId = req.user.id;

    if (!mongoose.Types.ObjectId.isValid(noteId)) {
      return res.status(400).json({ success: false, message: "Invalid note ID format" });
    }
    const note = await Note.findById(noteId);
    if (!note) return res.status(404).json({ success: false, message: "Note not found" });
    if (note.recipient.toString() !== userId) {
      return res.status(403).json({ success: false, message: "Not authorized" });
    }

    if (action === "Forward") {
      if (!forwardToId) return res.status(400).json({ success: false, message: "Forward recipient required" });

      note.status = "Forwarded";
      note.actionReason = reason;
      note.actionBy = userId;
      await note.save();

      const newNote = new Note({
        sender: userId,
        recipient: forwardToId,
        subject: note.subject ? `Fwd: ${note.subject.replace(/^(Fwd:\s*)+/i, '')}` : "",
        content: `[Forwarded] ${note.content}`,
        parentNote: note._id,
      });
      await newNote.save();

      const currentUser = await User.findById(userId);
      await Notification.create({ user: note.sender, message: `Your note was forwarded by ${currentUser.employeeName}`, type: "NoteStatusUpdate", relatedNote: note._id });
      await Notification.create({ user: forwardToId, message: `You received a forwarded note from ${currentUser.employeeName}`, type: "NoteReceived", relatedNote: newNote._id });

      return res.json({ success: true, message: "Note forwarded successfully" });
    }

    note.status = action;
    note.actionReason = reason;
    note.actionBy = userId;
    await note.save();

    const currentUser = await User.findById(userId);
    await Notification.create({ user: note.sender, message: `Your note was ${action.toLowerCase()} by ${currentUser.employeeName}`, type: "NoteStatusUpdate", relatedNote: note._id });

    res.json({ success: true, message: `Note ${action.toLowerCase()}ed successfully` });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ── Search users ──
exports.searchUsers = async (req, res) => {
  try {
    const { q } = req.query;
    if (!q) return res.json({ success: true, data: [] });
    const users = await User.find({
      $or: [
        { employeeName: { $regex: q, $options: "i" } },
        { email: { $regex: q, $options: "i" } },
      ],
      isActive: true,
    }).select("employeeName email").limit(10);
    res.json({ success: true, data: users });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
