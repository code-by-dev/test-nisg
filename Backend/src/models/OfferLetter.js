const mongoose = require("mongoose");

const OfferLetterSchema = new mongoose.Schema(
  {
    projectName: { type: String, trim: true, index: true },
    employeeName: { type: String, trim: true, index: true },
    employeeEmail: { type: String, trim: true, lowercase: true },
    employeePhone: { type: String, trim: true },
    employeeAddress: { type: String, trim: true },
    ctc: { type: Number },
    dateOfLetter: { type: String, trim: true },
    dateOfJoining: { type: String, trim: true },
    noticePeriod: { type: String, trim: true },
    insuranceBorneBy: { type: String, trim: true },
    gender: { type: String, trim: true },
    dateOfBirth: { type: String, trim: true },
    workLocation: { type: String, trim: true },
    workType: { type: String, trim: true },
    termsAndConditions: { type: String, trim: true },
    status: { type: String, default: "Pending" },
  },
  { timestamps: true }
);

module.exports = mongoose.model("OfferLetter", OfferLetterSchema);

