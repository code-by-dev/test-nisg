const mongoose = require("mongoose");

const ProjectCodeSchema = new mongoose.Schema(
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

    generatedCode:     { type: String, trim: true, index: true },

    // Financial fields (editable by Accounts role)
    revenueBooked:     [{ fy: String, amount: Number }],
    period:            { type: String, trim: true },

    submittedBy:       { type: String, trim: true }, 
    submittedByEmail:  { type: String, trim: true },
    workOrderPath:     { type: String },

    // Audit and tracking fields
    approvedInvoiceIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "Invoice" }],
    updatedBy:          { type: String, trim: true },
  },
  { timestamps: true, strict: false }
);

module.exports = mongoose.model("ProjectCode", ProjectCodeSchema);
