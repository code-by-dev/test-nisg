const mongoose = require("mongoose");

const payrollSchema = new mongoose.Schema({
  name: String,
  employeeCode: String,
  project: String,
  month: String,
  seatNo: String,
  lastWorkingDay: String,
  leaveWithoutPay: Number,
  exitDate: String,
  hrSpoc: String,
  remark: String
});

module.exports = mongoose.model("Payroll", payrollSchema);