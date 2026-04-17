const express = require("express");
const router = express.Router();

const Project = require("../models/Project");
const ProjectCode = require("../models/ProjectCode");
const OnboardingSubmission = require("../models/OnboardingSubmission");
const OfferLetter = require("../models/OfferLetter");
const User = require("../models/User");

// GET /api/dashboard/stats  — aggregate counts for the dashboard cards
router.get("/stats", async (req, res) => {
  try {
    const [totalProjects, totalOnboarding, totalOffers, totalUsers] = await Promise.all([
      ProjectCode.countDocuments(),
      OnboardingSubmission.countDocuments(),
      OfferLetter.countDocuments(),
      User.countDocuments(),
    ]);

    res.json({ success: true, totalProjects, totalOnboarding, totalOffers, totalUsers });
  } catch (err) {
    console.error("Dashboard stats error:", err);
    res.status(500).json({ success: false, message: "Failed to fetch stats" });
  }
});

// GET /api/dashboard/recent-employees
// Returns onboarding records whose status is "sent to respective department"
router.get("/recent-employees", async (req, res) => {
  try {
    const employees = await OnboardingSubmission.find({
      status: "sent to respective department",
    })
      .sort({ createdAt: -1 })
      .limit(10)
      .lean();

    res.json({ success: true, employees });
  } catch (err) {
    console.error("Recent employees error:", err);
    res.status(500).json({ success: false, message: "Failed to fetch employees" });
  }
});

// GET /api/dashboard/need-to-act
// Returns all onboarding submissions for the "Need to Act" table
router.get("/need-to-act", async (req, res) => {
  try {
    const employees = await OnboardingSubmission.find()
      .sort({ createdAt: -1 })
      .limit(20)
      .lean();

    res.json({ success: true, employees });
  } catch (err) {
    console.error("Need to act error:", err);
    res.status(500).json({ success: false, message: "Failed to fetch data" });
  }
});

module.exports = router;
