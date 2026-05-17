const express = require("express");
const router = express.Router();
const Attendance = require("../models/Attendance");

// POST save attendance records for a project+month+year (idempotent, no overwrites)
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
        payday: Number(r.payday),
        lop: Number(r.lop),
        remark: r.remark || "",
        hrSpoc: r.hrSpoc || "",
        monthlyCtc: r.monthlyCtc || "",
        savedBy: r.savedBy || "Admin",
        savedAt: new Date()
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
          doc.records[existingRecordIndex].employeeName = r.employeeName;
          doc.records[existingRecordIndex].payday = Number(r.payday);
          doc.records[existingRecordIndex].lop = Number(r.lop);
          doc.records[existingRecordIndex].remark = r.remark || "";
          doc.records[existingRecordIndex].hrSpoc = r.hrSpoc || "";
          doc.records[existingRecordIndex].monthlyCtc = r.monthlyCtc || "";
          doc.records[existingRecordIndex].savedBy = r.savedBy || "Admin";
          doc.records[existingRecordIndex].savedAt = new Date();
        } else {
          // Insert new
          doc.records.push({
            employeeCode: r.employeeCode,
            employeeName: r.employeeName,
            payday: Number(r.payday),
            lop: Number(r.lop),
            remark: r.remark || "",
            hrSpoc: r.hrSpoc || "",
            monthlyCtc: r.monthlyCtc || "",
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
router.get("/", async (req, res) => {
  try {
    const { projectId, month, year } = req.query;

    if (!projectId || !month || !year) {
      return res.status(400).json({ error: "Missing query parameters: projectId, month, year" });
    }

    const doc = await Attendance.findOne({ projectId, month, year }).lean();
    res.json(doc ? doc.records : []);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
