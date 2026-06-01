const express = require("express");
const router = express.Router();
console.log("[vendor-registrations] routes loaded (portal credentials v2, PATCH/PUT/POST update)");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const { protect } = require("../middleware/auth");
const {
  createVendorRegistration,
  listVendorRegistrations,
  getVendorRegistrationById,
  updateVendorRegistration,
  updateVendorStatus,
  generateVendorCredentials,
  getMyVendorProfile,
  updateMyVendorProfile,
} = require("../controllers/vendorRegistrationController");
const {
  listVerticalVendorInvoices,
  listAccountsVendorInvoices,
  getVendorInvoiceById,
  assignVendorInvoiceProject,
  forwardVendorInvoiceToAccounts,
  updateVerticalVendorInvoice,
  updateVendorInvoiceStatus,
  approveVendorInvoiceWithPayment,
  resubmitVendorInvoice,
} = require("../controllers/vendorInvoiceController");
const { paymentInvoiceUpload, invoiceUpload, paymentApproveUpload, optionalPaymentUpload, approvePaymentUpload } = require("./vendorInvoiceRoutes");

const uploadDir = path.join(__dirname, "..", "..", "uploads", "vendor_documents");
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const safeBase = path
      .basename(file.originalname, path.extname(file.originalname))
      .replace(/[^a-zA-Z0-9_-]/g, "_");
    cb(null, `${safeBase}_${Date.now()}${path.extname(file.originalname)}`);
  },
});

const ADDITIONAL_DOC_EXTENSIONS = new Set([
  ".pdf",
  ".doc",
  ".docx",
  ".jpg",
  ".jpeg",
  ".png",
  ".xls",
  ".xlsx",
]);

const upload = multer({
  storage,
  limits: { fileSize: 15 * 1024 * 1024, files: 8 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    if (file.fieldname === "additionalDocumentFile") {
      if (!ADDITIONAL_DOC_EXTENSIONS.has(ext)) {
        return cb(
          new Error(
            "Additional document must be PDF, Word, Excel, or image (JPG/PNG)"
          )
        );
      }
      return cb(null, true);
    }
    if (ext !== ".pdf") {
      return cb(new Error("Only PDF files are allowed"));
    }
    cb(null, true);
  },
});

const vendorUpload = upload.fields([
  { name: "panFile", maxCount: 1 },
  { name: "tanFile", maxCount: 1 },
  { name: "gstFile", maxCount: 1 },
  { name: "addressFile", maxCount: 1 },
  { name: "registrationFile", maxCount: 1 },
  { name: "cancelledChequeFile", maxCount: 1 },
  { name: "workOrderFile", maxCount: 1 },
  { name: "additionalDocumentFile", maxCount: 1 },
]);

router.post("/", protect, (req, res) => {
  vendorUpload(req, res, (err) => {
    if (err) {
      const message =
        err.code === "LIMIT_FILE_SIZE"
          ? "Each PDF must be smaller than 15 MB."
          : err.message || "File upload failed";
      return res.status(400).json({ success: false, message });
    }
    return createVendorRegistration(req, res);
  });
});
router.get("/", listVendorRegistrations);
router.get("/my-profile", protect, getMyVendorProfile);

const handleMyProfileUpdate = (req, res) => {
  vendorUpload(req, res, (err) => {
    if (err) {
      const message =
        err.code === "LIMIT_FILE_SIZE"
          ? "Each PDF must be smaller than 15 MB."
          : err.message || "File upload failed";
      return res.status(400).json({ success: false, message });
    }
    return updateMyVendorProfile(req, res);
  });
};

router.patch("/my-profile", protect, handleMyProfileUpdate);
router.put("/my-profile", protect, handleMyProfileUpdate);
router.post("/my-profile/update", protect, handleMyProfileUpdate);

// Vendor invoice workflow (before /:id routes)
router.get("/invoices/vertical", protect, listVerticalVendorInvoices);
router.get("/invoices/accounts", protect, listAccountsVendorInvoices);
router.get("/invoices/:id/detail", protect, getVendorInvoiceById);
router.get("/invoices/:invoiceId/detail", protect, (req, res) => {
  req.params.id = req.params.invoiceId;
  return getVendorInvoiceById(req, res);
});
router.put("/invoices/:id/assign-project", protect, assignVendorInvoiceProject);
router.post("/invoices/:id/forward", protect, forwardVendorInvoiceToAccounts);
router.post(
  "/invoices/approve-payment/:invoiceId",
  protect,
  approvePaymentUpload,
  (req, res) => {
    req.params.id = req.params.invoiceId;
    return approveVendorInvoiceWithPayment(req, res);
  }
);
router.post(
  "/invoices/:id/approve",
  protect,
  approvePaymentUpload,
  approveVendorInvoiceWithPayment
);
router.put("/invoices/:id/vertical-review", protect, updateVerticalVendorInvoice);
router.put("/invoices/:id/status", protect, optionalPaymentUpload, updateVendorInvoiceStatus);
router.post("/invoices/:id/resubmit", protect, invoiceUpload, resubmitVendorInvoice);

router.put("/:id/status", protect, updateVendorStatus);
router.post("/:id/generate-credentials", generateVendorCredentials);

const handleVendorUpdate = (req, res) => {
  vendorUpload(req, res, (err) => {
    if (err) {
      const message =
        err.code === "LIMIT_FILE_SIZE"
          ? "Each PDF must be smaller than 15 MB."
          : err.message || "File upload failed";
      return res.status(400).json({ success: false, message });
    }
    return updateVendorRegistration(req, res);
  });
};

router.patch("/:id", protect, handleVendorUpdate);
router.put("/:id", protect, handleVendorUpdate);
router.post("/update/:id", protect, handleVendorUpdate);
router.post("/:id/update", protect, handleVendorUpdate);

router.get("/:id", getVendorRegistrationById);

module.exports = router;
module.exports.handleVendorUpdate = handleVendorUpdate;
module.exports.handleMyProfileUpdate = handleMyProfileUpdate;
