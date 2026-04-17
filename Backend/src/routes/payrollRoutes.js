const express = require("express");
const router = express.Router();
const Onboarding = require("../models/OnboardingSubmission");
const Payroll = require("../models/Payroll");
const { exportPayrollExcel } = require("../controllers/payrollController");

// POST /api/payroll/export-excel
router.post("/payroll/export-excel", exportPayrollExcel);

// GET employees by project name or code
router.get("/onboarding", async (req, res) => {
  try {
    const { project } = req.query;

    const employees = await Onboarding.find({
      $or: [
        { projectName: { $regex: project, $options: "i" } },
        { projectCode: { $regex: project, $options: "i" } }
      ]
    });

    res.json(employees);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET filtered payroll data
router.get("/payroll/data", async (req, res) => {
  try {
    const { month, project } = req.query;
    let filter = {};
    if (month && month !== "all") {
      filter.month = month;
    }
    if (project && project !== "all") {
      filter.project = { $regex: project, $options: "i" };
    }
    const data = await Payroll.find(filter).lean();
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST save payroll data
router.post("/payroll", async (req, res) => {
  try {
    const data = req.body;

    const saved = await Payroll.insertMany(data);

    res.json({ message: "Payroll saved", saved });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET all project suggestions
router.get("/projects", async (req, res) => {
  try {
    const { search } = req.query;

    const projects = await Onboarding.find({
      $or: [
        { projectName: { $regex: search, $options: "i" } },
        { projectCode: { $regex: search, $options: "i" } }
      ]
    }).limit(10);

    res.json(projects);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;