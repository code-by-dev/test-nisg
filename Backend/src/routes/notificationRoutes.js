const express = require("express");
const { 
  getNotifications, 
  markAsRead, 
  deleteNotification 
} = require("../controllers/notificationController");
const { protect } = require("../middleware/auth");

const router = express.Router();

router.use(protect);

router.get("/", getNotifications);
router.post("/mark-as-read", markAsRead);
router.delete("/:id", deleteNotification);

module.exports = router;
