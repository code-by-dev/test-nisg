const mongoose = require("mongoose");

const DocumentSchema = new mongoose.Schema(
  {
    documentName: { type: String, trim: true, default: "" },
    filePath: { type: String, default: "" },
    originalFileName: { type: String, default: "" },
  },
  { _id: true }
);

const VendorInvoiceSchema = new mongoose.Schema(
  {
    vendorRegistrationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "VendorRegistration",
      required: true,
      index: true,
    },
    firmServiceProvider: { type: String, trim: true, default: "" },
    ownerName: { type: String, trim: true, default: "" },
    invoiceDate: { type: String, trim: true, default: "" },
    amountWithoutGst: { type: Number, default: 0 },
    gstAmount: { type: Number, default: 0 },
    totalAmount: { type: Number, default: 0 },
    periodOfService: { type: String, trim: true, default: "" },
    typesOfService: { type: [String], default: [] },
    typeOfService: { type: String, trim: true, default: "" },
    documents: { type: [DocumentSchema], default: [] },
    submittedBy: { type: String, trim: true, default: "" },
    submittedByEmail: { type: String, trim: true, default: "" },
    vendorRemarks: { type: String, trim: true, default: "" },
    status: {
      type: String,
      enum: [
        "pending_vertical",
        "forwarded",
        "returned",
        "returned_to_vertical",
        "approved",
        "rejected",
        "pending",
      ],
      default: "pending_vertical",
    },
    projectCodeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ProjectCode",
      default: null,
    },
    projectName: { type: String, trim: true, default: "", index: true },
    generatedCode: { type: String, trim: true, default: "" },
    /** Same value as generatedCode — stored for Accounts / reports */
    projectCode: { type: String, trim: true, default: "" },
    /** Snapshot from last successful forward — kept through return / vendor resubmit */
    assignedProjectCodeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ProjectCode",
      default: null,
    },
    assignedProjectName: { type: String, trim: true, default: "" },
    assignedProjectCode: { type: String, trim: true, default: "" },
    /** Shown to vendor only when vertical admin returns the invoice */
    verticalRemarks: { type: String, trim: true, default: "" },
    /** Internal note when forwarding to Accounts — not shown to vendor */
    verticalForwardRemarks: { type: String, trim: true, default: "" },
    verticalReviewedBy: { type: String, trim: true, default: "" },
    verticalReviewedAt: { type: Date },
    /** True after vertical admin returns invoice to vendor (stays true through vendor resubmit) */
    returnedToVendorByVertical: { type: Boolean, default: false },
    /** Set when vendor edits and resubmits after vertical admin returned the invoice */
    vendorResubmittedAt: { type: Date },
    /** Return-to-vertical remarks from Accounts (status action — not approval notes) */
    remarks: { type: String, trim: true, default: "" },
    /** Optional remarks when Accounts approves with payment — shown to Accounts & vendor */
    paymentApprovalRemarks: { type: String, trim: true, default: "" },
    /** @deprecated use paymentApprovalRemarks — kept for older records */
    accountsApprovalRemarks: { type: String, trim: true, default: "" },
    reviewedBy: { type: String, trim: true, default: "" },
    reviewedAt: { type: Date },
    utrNumber: { type: String, trim: true, default: "" },
    paymentDate: { type: String, trim: true, default: "" },
    paymentAmount: { type: Number, default: 0 },
    incomeTaxDeducted: { type: Number, default: 0 },
    gstDeducted: { type: Number, default: 0 },
    paymentDocuments: { type: [DocumentSchema], default: [] },
  },
  { timestamps: true, collection: "vendor_invoices" }
);

module.exports = mongoose.model("VendorInvoice", VendorInvoiceSchema);
