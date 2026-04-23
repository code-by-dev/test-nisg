const express = require("express");
const { 
  sendNote, 
  getMyNotes, 
  getNoteById, 
  handleNoteAction, 
  searchUsers 
} = require("../controllers/noteController");
const { protect } = require("../middleware/auth");

const router = express.Router();

router.use(protect);

router.post("/send", sendNote);
router.get("/my-notes", getMyNotes);
router.get("/search-users", searchUsers);
router.get("/:id", getNoteById);
router.post("/:id/action", handleNoteAction);

module.exports = router;
