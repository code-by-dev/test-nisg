const mongoose = require("mongoose");

const invoiceSchema = new mongoose.Schema({
  // Old fields
  month: { type: String, required: true },
  projectName: { type: String, required: true },
  resource: { type: String },
  ctc: { type: Number },
  workingDays: { type: Number },
  payDays: { type: Number },
  adminFeePercent: { type: Number },
  salaryBilled: { type: Number },
  adminFee: { type: Number },
  gst: { type: Number },
  totalAmount: { type: Number },
  remarks: { type: String },
  invoiceNumber: { type: String },
  invoiceFilePath: { type: String },
  signatureFileId: { type: String },
  signatureFileName: { type: String },
  bankAccountName: { type: String },
  bankAccountNo: { type: String },
  bankIfsc: { type: String },
  bankName: { type: String },
  regCin: { type: String },
  regPan: { type: String },
  regGstn: { type: String },
  regStateCode: { type: String },
  regHsnSac: { type: String },

  // New fields
  projectId: String,
  year: String,
  financialYear: String,
  invoiceNo: String,
  invoiceDate: String,
  invoiceMonth: String,
  to: {
    name: String,
    designation: String,
    address: String,
    gstNo: String,
    state: String,
    refWorkOrder: String
  },
  ctcAmount: Number,
  description: String,
  managementFeesPercent: Number,
  managementFeesAmount: Number,
  otherAmount: Number,
  otherAmountDesc: String,
  subTotal: Number,
  cgst: Number,
  sgst: Number,
  total: Number,
  amountInWords: String,
  bankDetails: {
    accountNo: String,
    ifsCode: String,
    cin: String,
    panNo: String,
    gstnNo: String,
    stateCode: String,
    hsnSac: String
  },
  annexureData: [{
    serialNo: Number,
    employeeCode: String,
    employeeName: String,
    designation: String,
    dateOfJoining: String,
    lastWorkingDay: String,
    paydays: Number,
    monthlyRate: Number,
    salaryPaid: Number,
    remarks: String
  }],
  status: { type: String, default: 'pending' },
  // History of status changes
  statusHistory: [{
    status: String,
    by: String,
    at: { type: Date, default: Date.now },
    remark: String
  }],
  approvalDocFileId: String,
  approvalDocFileName: String,
  approvedAt: Date,
  approvedBy: String,
  generatedBy: String,
  generatedAt: { type: Date, default: Date.now }
}, {
  timestamps: true
});

module.exports = mongoose.model("Invoice", invoiceSchema);
