const mongoose = require("mongoose");

const attendanceRecordSchema = new mongoose.Schema({
  employeeCode: { type: String, required: true },
  employeeName: String,
  payday: Number,
  lop: Number,
  monthlyRate: Number,
  monthlyCtc: String,
  remark: String,
  hrSpoc: String,
  // Salary revision fields
  oldCtc: String,
  newCtc: String,
  revisedFrom: String,        // ISO date string of effectiveFrom
  ctcApplicable: String,      // The CTC actually used for that month's payroll
  revisionRemarks: String,
  dateOfJoining: String,
  dateOfResign: String,
  dateOfLeaving: String,
  bankHold: String,
  resignRemarks: String,
  savedAt: { type: Date, default: Date.now },
  savedBy: String
});

const attendanceSchema = new mongoose.Schema({
  projectId: { type: String, required: true },
  projectName: String,
  month: { type: String, required: true },     // e.g. "May"
  year: { type: String, required: true },      // e.g. "2025"
  records: [attendanceRecordSchema]
});

// Ensure a compound index for rapid retrieval
attendanceSchema.index({ projectId: 1, month: 1, year: 1 });

module.exports = mongoose.model("Attendance", attendanceSchema);
