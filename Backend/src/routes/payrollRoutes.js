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

    const applySpocFilter = req.query.filterBySpoc === 'true';

    if (applySpocFilter) {
      if (req.user) {
        const Project = require("../models/Project");
        const escapeRegExp = (string) => string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const userProjects = await Project.find({
          $or: [
            { createdBy: req.user._id },
            { hrSpoc: { $regex: escapeRegExp(req.user.email), $options: "i" } }
          ]
        }).select("projectCode projectName").lean();

        const pCodes = userProjects.map(p => p.projectCode).filter(Boolean);
        const pNames = userProjects.map(p => p.projectName).filter(Boolean);

        if (pCodes.length === 0 && pNames.length === 0) {
          filter._id = null;
        } else {
          filter.$and = filter.$and || [];
          filter.$and.push({
            $or: [
              { project: { $in: pNames } },
              { project: { $in: pCodes } },
              { projectName: { $in: pNames } },
              { projectCode: { $in: pCodes } }
            ]
          });
        }
      } else {
        filter._id = null; // Enforce auth
      }
    }

    const data = await Payroll.find(filter).lean();

    // Pull monthlyCTC from the base employee document, not the monthly record
    const enrichedData = await Promise.all(data.map(async (record) => {
      let baseCtc = "";
      if (record.employeeCode) {
        const emp = await Onboarding.findOne({ employeeCode: record.employeeCode }).lean();
        if (emp && emp.monthlyCTC) baseCtc = emp.monthlyCTC;
      } else if (record.employeeId) {
        const emp = await Onboarding.findById(record.employeeId).lean();
        if (emp && emp.monthlyCTC) baseCtc = emp.monthlyCTC;
      }
      
      if (baseCtc) {
        record.monthlyCTC = baseCtc;
        record.monthlyCtc = baseCtc;
      }
      return record;
    }));

    res.json(enrichedData);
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

      // Save monthlyCTC on the base employee document directly from the Excel upload
      const parsedMonthlyCTC = item.monthlyCTC || item.monthlyCtc || item.ctc;
      if (item.employeeId && parsedMonthlyCTC) {
        await Onboarding.findByIdAndUpdate(item.employeeId, { monthlyCTC: parsedMonthlyCTC });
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
    
    let filter = {};
    if (search) {
      filter.$or = [
        { projectName: { $regex: search, $options: "i" } },
        { projectCode: { $regex: search, $options: "i" } }
      ];
    }

    const applySpocFilter = req.query.filterBySpoc === 'true';
    if (applySpocFilter) {
      let userId = null;
      let userEmail = null;
      const authHeader = req.headers.authorization || "";
      if (authHeader.startsWith("Bearer ")) {
        const token = authHeader.slice(7);
        try {
          const jwt = require("jsonwebtoken");
          const SECRET_KEY = process.env.JWT_SECRET || "your-secret-key-change-in-production";
          const decoded = jwt.verify(token, SECRET_KEY);
          userId = decoded.userId;
          userEmail = decoded.email;
        } catch (_) {}
      }

      if (userId && userEmail) {
        const Project = require("../models/Project");
        const escapeRegExp = (string) => string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const userProjects = await Project.find({
          $or: [
            { createdBy: userId },
            { hrSpoc: { $regex: escapeRegExp(userEmail), $options: "i" } }
          ]
        }).select("projectCode projectName").lean();

        const pCodes = userProjects.map(p => p.projectCode).filter(Boolean);
        const pNames = userProjects.map(p => p.projectName).filter(Boolean);

        if (pCodes.length === 0 && pNames.length === 0) {
          filter._id = null; // Enforce empty results
        } else {
          filter.$and = filter.$and || [];
          filter.$and.push({
            $or: [
              { projectCode: { $in: pCodes } },
              { projectName: { $in: pNames } }
            ]
          });
        }
      } else {
        filter._id = null;
      }
    }

    const projects = await Onboarding.find(filter).limit(100);

    res.json(projects);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;