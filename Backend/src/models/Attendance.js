const mongoose = require("mongoose");

const attendanceRecordSchema = new mongoose.Schema({
  employeeCode: { type: String, required: true },
  employeeName: String,
  payday: Number,
  lop: Number,
  arrear: Number,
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
  // Tab 2 - New Joiner Pay Master
  basic: String,
  daAllowance: String,
  cca: String,
  childHostel: String,
  hra: String,
  specialAllowance: String,
  booksAndMagazineAllowance: String,
  eduall: String,
  uniformAllowance: String,
  communicationAllowance: String,
  drvall: String,
  fulall: String,
  sodexo: String,
  gift: String,
  ltarim: String,
  employerEsi: String,
  employerPf: String,
  gratuity: String,
  variablePay: String,
  ctc: String,
  avpay: String,
  mvpay: String,
  // Tab 4 / Tab 7 - HRD Master
  dol: String,
  dateOfBirth: String,
  gender: String,
  region: String,
  locName: String,
  state: String,
  payrollGroup: String,
  vertical: String,
  dsgName: String,
  grdName: String,
  businessUnit: String,
  functionName: String,
  costName: String,
  panNo: String,
  pfNo: String,
  esiNo: String,
  uanNo: String,
  aadhaarNo: String,
  maritalStatus: String,
  fatherHusbandName: String,
  bankName: String,
  bankAccountNo: String,
  ifscCode: String,
  email: String,
  mobileNo: String,
  // Tab 5 - One Time Payment
  bonus: String,
  varpay: String,
  awdall: String,
  othern: String,
  matben: String,
  lvncas: String,
  notpay: String,
  refbon: String,
  incent: String,
  relall: String,
  vpPrvYr: String,
  vpCurYr: String,
  projectAllowance: String,
  vpf: String,
  gpfded: String,
  hbaded: String,
  apgli: String,
  cugded: String,
  gsided: String,
  othded: String,
  lonSaladv: String,
  lonOther: String,
  insded: String,
  lunded: String,
  notded: String,
  donate: String,
  // Tab 8 - Medical
  medicalSelf: String,
  medicalParents: String,
  medicalParentsSenior: String,
  handicappedChild: String,
  medicalRelatives: String,
  // Common
  sheetName: String,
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
