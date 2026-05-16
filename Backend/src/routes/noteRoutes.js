const express = require("express");
const {
  sendNote,
  getMyNotes,
  getNoteById,
  getThread,
  downloadAttachment,
  handleNoteAction,
  searchUsers,
  uploadMiddleware,
} = require("../controllers/noteController");
const { protect } = require("../middleware/auth");

const router = express.Router();

router.use(protect);

router.post("/send", uploadMiddleware, sendNote);
router.get("/my-notes", getMyNotes);
router.get("/search-users", searchUsers);
router.get("/:id/thread", getThread);
router.get("/:id/attachment/:attachmentId", downloadAttachment);
router.get("/:id", getNoteById);
router.post("/:id/action", handleNoteAction);

module.exports = router;
