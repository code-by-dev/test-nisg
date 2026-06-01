const mongoose = require("mongoose");

const VendorRegistrationSchema = new mongoose.Schema(
  {
    firmServiceProvider: { type: String, trim: true, required: true, index: true },
    ownerName: { type: String, trim: true, default: "" },
    detailsServiceProvider: { type: String, trim: true, default: "" },

    pan: { type: String, trim: true, default: "" },
    tan: { type: String, trim: true, default: "" },
    gst: { type: String, trim: true, default: "" },
    address: { type: String, trim: true, default: "" },
    registrationNumber: { type: String, trim: true, default: "" },

    /** Vendor contact email (entered on New Request form; not the vertical admin login). */
    email: { type: String, trim: true, lowercase: true, default: "" },
    mobileNumber: { type: String, trim: true, default: "" },
    alternateMobileNumber: { type: String, trim: true, default: "" },
    servicesProvided: [{ type: String, trim: true }],

    copyOfWorkOrder: { type: String, trim: true, default: "" },
    dateOfStartService: { type: String, trim: true, default: "" },
    dateOfCompletionService: { type: String, trim: true, default: "" },
    paymentMode: { type: String, trim: true, default: "" },

    placeOfSupplyCity: { type: String, trim: true, default: "" },
    placeOfSupplyState: { type: String, trim: true, default: "" },
    bankAccountNumber: { type: String, trim: true, default: "" },
    ifscCode: { type: String, trim: true, default: "" },

    panFilePath: { type: String, default: "" },
    tanFilePath: { type: String, default: "" },
    gstFilePath: { type: String, default: "" },
    addressFilePath: { type: String, default: "" },
    registrationFilePath: { type: String, default: "" },
    cancelledChequeFilePath: { type: String, default: "" },
    workOrderFilePath: { type: String, default: "" },
    additionalDocumentFilePath: { type: String, default: "" },

    submittedBy: { type: String, trim: true, default: "" },
    /** Email of the vertical admin who submitted the request (from auth; not vendor email). */
    submittedByEmail: { type: String, trim: true, lowercase: true, default: "" },
    submittedByUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    status: {
  type: String,
  enum: ["pending", "approved", "rejected"],
  default: "pending"
},

    submissionRemarks: { type: String, trim: true, default: "" },
    remarks: { type: String, trim: true, default: "" },
    reviewedBy: { type: String, trim: true, default: "" },

    portalEmail: { type: String, trim: true, lowercase: true, default: "" },
    portalPassword: { type: String, default: "" },
    portalUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("VendorRegistration", VendorRegistrationSchema);
