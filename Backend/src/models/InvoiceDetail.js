const mongoose = require("mongoose");

const InvoiceDetailSchema = new mongoose.Schema(
  {
    // Project
    projectName: { type: String, trim: true },

    // Tax Invoice
    invoiceNo:    { type: String, trim: true },
    invoiceDate:  { type: String, trim: true },
    invoiceMonth: { type: String, trim: true },

    // Recipient
    toName:      { type: String, trim: true },
    toDesignation: { type: String, trim: true },
    toAddress1:  { type: String, trim: true },
    toAddress2:  { type: String, trim: true },
    gstNo:       { type: String, trim: true, uppercase: true },
    state:       { type: String, trim: true },
    ref:         { type: String, trim: true },

    // Meta
    submittedBy:      { type: String, trim: true },
    submittedByEmail: { type: String, trim: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model("InvoiceDetail", InvoiceDetailSchema);
