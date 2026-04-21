const mongoose = require("mongoose");

const ProjectCodeRequestSchema = new mongoose.Schema(
  {
    ministryState:     { type: String, trim: true },
    client:            { type: String, trim: true },
    projectName:       { type: String, trim: true, index: true },
    projectShortForm:  { type: String, trim: true },
    baseLocation:      { type: String, trim: true },
    country:           { type: String, trim: true },
    billingState:      { type: String, trim: true },
    startYear:         { type: String, trim: true },
    buCode:            { type: String, trim: true },
    accountManager:    { type: String, trim: true },
    reportingManager:  { type: String, trim: true },

    // Set on approval
    generatedCode:     { type: String, trim: true, default: "" },

    status:            { type: String, enum: ["pending", "approved", "rejected"], default: "pending" },
    submittedBy:       { type: String, trim: true },   // employee name from localStorage
    submittedByEmail:  { type: String, trim: true },
    rejectionReason:   { type: String, trim: true, default: "" },
    workOrderPath:     { type: String },
  },
  { timestamps: true }
);

module.exports = mongoose.model("ProjectCodeRequest", ProjectCodeRequestSchema);
