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
const getPayrollData = async (req, res) => {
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
};

router.get("/payroll/data", getPayrollData);
router.get("/data", getPayrollData);

// POST save payroll data
const savePayrollData = async (req, res) => {
  try {
    const data = Array.isArray(req.body) ? req.body : [req.body];
    const saved = [];

    for (const item of data) {
      const filter = {
        project: item.project,
        month: item.month
      };

      if (item.employeeCode) {
        filter.employeeCode = item.employeeCode;
      } else {
        filter.name = item.name;
      }

      const update = {
        name: item.name,
        employeeCode: item.employeeCode || "",
        project: item.project,
        month: item.month,
        seatNo: item.seatNo,
        lastWorkingDay: item.lastWorkingDay || "",
        leaveWithoutPay: item.leaveWithoutPay,
        exitDate: item.exitDate || "",
        hrSpoc: item.hrSpoc || "",
        remark: item.remark || ""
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

router.post("/payroll", savePayrollData);
router.post("/", savePayrollData);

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