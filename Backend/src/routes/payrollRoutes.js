const express = require("express");
const router = express.Router();
const Onboarding = require("../models/OnboardingSubmission");
const Payroll = require("../models/Payroll");
const { protect } = require("../middleware/auth");
const { authorizeHR } = require("../middleware/authorizeRole");
const {
  exportPayrollExcel,
  getPayrollHistory,
  getPayrollEntry,
  updatePayrollEntry
} = require("../controllers/payrollController");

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
const getPayrollData = async (req, res) => {
  try {
    const { month, year, project } = req.query;
    let filter = {};
    if (month && month !== "all") {
      filter.month = month;
    }
    if (year && year !== "all") {
      filter.year = year;
    }
    if (project && project !== "all") {
      filter.project = { $regex: project, $options: "i" };
    }
    const data = await Payroll.find(filter).lean();
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

router.get("/payroll/data", protect, authorizeHR, getPayrollData);
router.get("/data", protect, authorizeHR, getPayrollData);
router.get("/history", getPayrollHistory);

// POST save payroll data
const savePayrollData = async (req, res) => {
  try {
    const data = Array.isArray(req.body) ? req.body : [req.body];
    const saved = [];

    for (const item of data) {
      const filter = {
        project: item.project,
        month: item.month,
        year: item.year || ""
      };

      if (item.employeeId) {
        filter.employeeId = item.employeeId;
      } else if (item.employeeCode) {
        filter.employeeCode = item.employeeCode;
      } else {
        filter.name = item.name;
      }

      const update = {
        employeeId: item.employeeId || undefined,
        name: item.name,
        employeeCode: item.employeeCode || "",
        project: item.project,
        projectName: item.projectName || item.project || "",
        projectCode: item.projectCode || item.project || "",
        month: item.month,
        year: item.year || "",
        monthLabel: item.monthLabel || `${item.month || ""} ${item.year || ""}`.trim(),
        seatNo: item.seatNo,
        lastWorkingDay: item.lastWorkingDay || "",
        leaveWithoutPay: item.leaveWithoutPay || 0,
        exitDate: item.exitDate || "",
        hrSpoc: item.hrSpoc || "",
        remark: item.remark || "",
        sheetName: item.sheetName || "Payroll Sheet"
      };

      const doc = await Payroll.findOneAndUpdate(filter, update, {
        new: true,
        upsert: true
      });
      saved.push(doc);
    }

    res.json({ message: "Payroll saved successfully", saved });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

router.post("/payroll", protect, authorizeHR, savePayrollData);
router.post("/", protect, authorizeHR, savePayrollData);
router.get("/:id", protect, authorizeHR, getPayrollEntry);
router.patch("/:id", protect, authorizeHR, updatePayrollEntry);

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