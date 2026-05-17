const mongoose = require("mongoose");

const invoiceSchema = new mongoose.Schema({
  month: { type: String, required: true },
  projectName: { type: String, required: true },
  resource: { type: String },
  ctc: { type: Number, required: true },
  workingDays: { type: Number, required: true },
  payDays: { type: Number, required: true },
  adminFeePercent: { type: Number, required: true },
  salaryBilled: { type: Number, required: true },
  adminFee: { type: Number, required: true },
  gst: { type: Number, required: true },
  totalAmount: { type: Number, required: true },
  status: { type: String, default: "Pending with Accounts" },
  remarks: { type: String },
  invoiceNumber: { type: String },
  invoiceFilePath: { type: String },
  invoiceNo: { type: String },
  invoiceDate: { type: String },
  invoiceMonth: { type: String },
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
  regHsnSac: { type: String }
}, {
  timestamps: true
});

module.exports = mongoose.model("Invoice", invoiceSchema);
