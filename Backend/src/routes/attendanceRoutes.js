const express = require("express");
const router = express.Router();
const Attendance = require("../models/Attendance");
const OnboardingSubmission = require("../models/OnboardingSubmission");

const normalizeString = (value) => String(value || "").trim();
const escapeRegExp = (value) => String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const normalizeNumericCtc = (value) => {
  const text = String(value || "").trim();
  if (!text) return "";
  return text.replace(/,/g, "").replace(/[^\d.\-]/g, "");
};

// POST save attendance records for a project+month+year (CTC is NOT saved here - it comes from OnboardingSubmission)
router.post("/save", async (req, res) => {
  try {
    const { projectId, projectName, month, year, records } = req.body;

    if (!projectId || !month || !year || !records || !Array.isArray(records)) {
      return res.status(400).json({ error: "Missing required fields or records must be an array" });
    }

    let doc = await Attendance.findOne({ projectId, month, year });

    if (!doc) {
      // Create new document
      const recordItems = records.map(r => ({
        employeeCode: r.employeeCode,
        employeeName: r.employeeName,
        payday: r.payday !== undefined && r.payday !== '' ? Number(r.payday) : undefined,
        lop: r.lop !== undefined && r.lop !== '' ? Number(r.lop) : undefined,
        remark: r.remark || "",
        hrSpoc: r.hrSpoc || "",
        dateOfJoining: r.dateOfJoining || "",
        dateOfResign: r.dateOfResign || "",
        dateOfLeaving: r.dateOfLeaving || "",
        bankHold: r.bankHold || "",
        resignRemarks: r.resignRemarks || "",
        savedBy: r.savedBy || "Admin",
        savedAt: new Date()
        // NOTE: monthlyCtc is NOT saved here - it comes from OnboardingSubmission
      }));

      doc = new Attendance({
        projectId,
        projectName: projectName || "",
        month,
        year,
        records: recordItems
      });

      await doc.save();
    } else {
      // Document exists, update matching records or push new ones
      for (const r of records) {
        const existingRecordIndex = doc.records.findIndex(existing => existing.employeeCode === r.employeeCode);
        if (existingRecordIndex !== -1) {
          // Update existing
          const existing = doc.records[existingRecordIndex];
          existing.employeeName = r.employeeName;
          if (r.payday !== undefined && r.payday !== '') {
            existing.payday = Number(r.payday);
          }
          if (r.lop !== undefined && r.lop !== '') {
            existing.lop = Number(r.lop);
          }
          if ("remark" in r) {
            existing.remark = r.remark || "";
          }
          if ("hrSpoc" in r) {
            existing.hrSpoc = r.hrSpoc || "";
          }
          if ("dateOfJoining" in r) {
            existing.dateOfJoining = r.dateOfJoining || "";
          }
          if ("dateOfResign" in r) {
            existing.dateOfResign = r.dateOfResign || "";
          }
          if ("dateOfLeaving" in r) {
            existing.dateOfLeaving = r.dateOfLeaving || "";
          }
          if ("bankHold" in r) {
            existing.bankHold = r.bankHold || "";
          }
          if ("resignRemarks" in r) {
            existing.resignRemarks = r.resignRemarks || "";
          }
          existing.savedBy = r.savedBy || "Admin";
          existing.savedAt = new Date();
        } else {
          // Insert new
          doc.records.push({
            employeeCode: r.employeeCode,
            employeeName: r.employeeName,
            payday: r.payday !== undefined && r.payday !== '' ? Number(r.payday) : undefined,
            lop: r.lop !== undefined && r.lop !== '' ? Number(r.lop) : undefined,
            remark: r.remark || "",
            hrSpoc: r.hrSpoc || "",
            dateOfJoining: r.dateOfJoining || "",
            dateOfResign: r.dateOfResign || "",
            dateOfLeaving: r.dateOfLeaving || "",
            bankHold: r.bankHold || "",
            resignRemarks: r.resignRemarks || "",
            savedBy: r.savedBy || "Admin",
            savedAt: new Date()
          });
        }
      }
      await doc.save();
    }

    res.json({ success: true, message: "Attendance records processed successfully", doc });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET attendance records for a project+month+year
// CTC is fetched from OnboardingSubmission and added to each record
router.get("/", async (req, res) => {
  try {
    const { projectId, month, year } = req.query;

    if (!projectId || !month || !year) {
      return res.status(400).json({ error: "Missing query parameters: projectId, month, year" });
    }

    // Map short month names to full ones to handle robust multi-select months query
    const shortToFullMonth = {
      'jan': 'January', 'feb': 'February', 'mar': 'March', 'apr': 'April', 'may': 'May', 'jun': 'June',
      'jul': 'July', 'aug': 'August', 'sep': 'September', 'oct': 'October', 'nov': 'November', 'dec': 'December'
    };

    const monthsInput = Array.isArray(month) ? month : [month];
    const months = monthsInput.map(m => {
      if (!m) return m;
      const lower = m.toLowerCase().trim();
      return shortToFullMonth[lower] || shortToFullMonth[lower.slice(0, 3)] || m;
    });

    const docs = await Attendance.find({
      projectId,
      month: { $in: months },
      year
    }).lean();

    // Merge all records across months, latest record wins per employee
    const merged = {};
    docs.forEach(doc => {
      if (doc && doc.records) {
        doc.records.forEach(r => {
          merged[r.employeeCode] = { 
            ...(merged[r.employeeCode] || {}), 
            ...r,
            month: doc.month,
            year: doc.year
          };
        });
      }
    });

    let records = Object.values(merged);

    // For each record, fetch the CTC from OnboardingSubmission (set once during onboarding)
    if (records.length > 0) {
      records = await Promise.all(records.map(async (record) => {
        const employeeCode = normalizeString(record.employeeCode);
        const projectCode = normalizeString(projectId);

        let onboarding = null;
        if (employeeCode) {
          const employeeCodeRegex = new RegExp(`^${escapeRegExp(employeeCode)}$`, "i");
          const baseQuery = { employeeCode: employeeCodeRegex };

          if (projectCode) {
            const projectCodeRegex = new RegExp(`^${escapeRegExp(projectCode)}$`, "i");
            onboarding = await OnboardingSubmission.findOne({
              ...baseQuery,
              $or: [
                { projectCode: projectCodeRegex },
                { projectName: projectCodeRegex }
              ]
            }).lean();
          }

          if (!onboarding) {
            onboarding = await OnboardingSubmission.findOne(baseQuery).lean();
          }
        }

        const rawRecordCtc = record.monthlyCTC || record.monthlyCtc || "";
        const rawCtc = onboarding ? (onboarding.monthlyCTC || onboarding.ctc || rawRecordCtc) : rawRecordCtc;
        const cleanedCtc = normalizeNumericCtc(rawCtc);
        record.monthlyCtc = cleanedCtc;
        record.monthlyCTC = cleanedCtc;

        return record;
      }));
    }

    // Support both the legacy direct array response and the new { success: true, data: [...] } wrapper
    if (Array.isArray(month)) {
      res.json({ success: true, data: records });
    } else {
      res.json(records);
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
