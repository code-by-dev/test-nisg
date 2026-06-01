const mongoose = require("mongoose");

const payrollSchema = new mongoose.Schema({
  employeeId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: false
  },
  name: {
    type: String,
    trim: true
  },
  employeeCode: {
    type: String,
    trim: true
  },
  project: {
    type: String,
    trim: true
  },
  projectName: {
    type: String,
    trim: true
  },
  projectCode: {
    type: String,
    trim: true
  },
  month: {
    type: String,
    trim: true
  },
  year: {
    type: String,
    trim: true
  },
  monthLabel: {
    type: String,
    trim: true
  },
  seatNo: String,
  lastWorkingDay: String,
  leaveWithoutPay: {
    type: Number,
    default: 0
  },
  monthlyRate: {
    type: Number,
    default: 0
  },
  exitDate: String,
  hrSpoc: String,
  remark: String,
  sheetName: {
    type: String,
    trim: true,
    default: "Payroll Sheet"
  }
}, { timestamps: true });

module.exports = mongoose.model("Payroll", payrollSchema);