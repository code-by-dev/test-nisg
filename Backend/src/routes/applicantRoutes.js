const express = require("express");
const router = express.Router();
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { protect } = require("../middleware/auth");
const JobApplication = require("../models/JobApplication");

// POST /api/applicant/login
router.post("/login", async (req, res) => {
  try {
    const { userId, password } = req.body;

    if (!userId || !password) {
      return res.status(400).json({ success: false, message: "User ID and password are required." });
    }

    // userId sent from frontend is the email address
    const user = await User.findOne({
      email: userId.toLowerCase().trim(),
      employeeType: "Employee",
    });

    if (!user) {
      return res.status(401).json({ success: false, message: "Invalid credentials." });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: "Invalid credentials." });
    }

    // Use 'userId' as the JWT payload key to match the existing auth middleware
    const token = jwt.sign(
      { userId: user._id, email: user.email, employeeType: user.employeeType },
      process.env.JWT_SECRET,
      { expiresIn: "7d" }
    );

    res.json({
      success: true,
      token,
      applicant: {
        id: user._id,
        name: user.employeeName,
        email: user.email,
      },
    });
  } catch (err) {
    console.error("[ApplicantLogin]", err.message);
    res.status(500).json({ success: false, message: "Server error." });
  }
});

// GET /api/applicant/my-applications  (JWT protected)
router.get("/my-applications", protect, async (req, res) => {
  try {
    const applications = await JobApplication.find({
      email: req.user.email.toLowerCase().trim(),
    })
      .select("projectName designation createdAt status updatedAt")
      .sort({ createdAt: -1 });

    res.json({ success: true, applications });
  } catch (err) {
    console.error("[MyApplications]", err.message);
    res.status(500).json({ success: false, message: "Server error." });
  }
});

module.exports = router;
