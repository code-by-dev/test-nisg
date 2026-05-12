const express = require("express");
const {
  registerUser,
  loginUser,
  getAllUsers,
  deleteUser,
  updateName,
  changePassword,
  requestForgotPasswordOtp,
  resetPasswordWithOtp,
  updateUser,
  getHrUserEmails,
} = require("../controllers/authController");

const router = express.Router();

// Health check endpoint (no auth required)
router.get("/health", (req, res) => {
  res.status(200).json({ success: true, message: "Backend is running" });
});

// Auth routes
router.post("/register", registerUser);
router.post("/login", loginUser);
router.post("/get-users", getAllUsers);
router.post("/delete-user", deleteUser);
router.put("/update-name", updateName);
router.put("/change-password", changePassword);
router.post("/forgot-password", requestForgotPasswordOtp);
router.post("/reset-password", resetPasswordWithOtp);
router.post("/update-user", updateUser);
router.get("/hr-emails", getHrUserEmails);

module.exports = router;
