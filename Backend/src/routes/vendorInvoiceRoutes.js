const express = require("express");
const router = express.Router();
console.log("[vendor-invoices] routes loaded");
const path = require("path");
const fs = require("fs");
const multer = require("multer");
const { protect } = require("../middleware/auth");
const {
  submitVendorInvoice,
  resubmitVendorInvoice,
  listMyVendorInvoices,
  listVerticalVendorInvoices,
  listAccountsVendorInvoices,
  listReceivedVendorInvoices,
  getVendorInvoiceById,
  assignVendorInvoiceProject,
  forwardVendorInvoiceToAccounts,
  repairAccountsInvoiceQueue,
  updateVerticalVendorInvoice,
  updateVendorInvoiceStatus,
  approveVendorInvoiceWithPayment,
} = require("../controllers/vendorInvoiceController");

const uploadDir = path.join(__dirname, "..", "..", "uploads", "vendor_invoices");
const paymentUploadDir = path.join(__dirname, "..", "..", "uploads", "vendor_invoice_payments");
[uploadDir, paymentUploadDir].forEach((dir) => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const safeBase = path
      .basename(file.originalname, path.extname(file.originalname))
      .replace(/[^a-zA-Z0-9_-]/g, "_");
    cb(null, `${safeBase}_${Date.now()}${path.extname(file.originalname)}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    const allowed = [".pdf", ".jpg", ".jpeg", ".png", ".doc", ".docx"];
    if (!allowed.includes(ext)) {
      return cb(new Error("Allowed file types: PDF, JPG, PNG, DOC, DOCX"));
    }
    cb(null, true);
  },
});

const handleMulterUpload = (multerInstance, fieldName, maxCount) => (req, res, next) => {
  multerInstance.array(fieldName, maxCount)(req, res, (err) => {
    if (err) {
      const message =
        err.code === "LIMIT_FILE_SIZE"
          ? "Each file must be smaller than 10 MB."
          : err.message || "File upload failed";
      return res.status(400).json({ success: false, message });
    }
    return next();
  });
};

const invoiceUpload = handleMulterUpload(upload, "documentFiles", 20);

const paymentStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, paymentUploadDir),
  filename: (_req, file, cb) => {
    const safeBase = path
      .basename(file.originalname, path.extname(file.originalname))
      .replace(/[^a-zA-Z0-9_-]/g, "_");
    cb(null, `payment_${safeBase}_${Date.now()}${path.extname(file.originalname)}`);
  },
});

const paymentUpload = multer({
  storage: paymentStorage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    const allowed = [".pdf", ".jpg", ".jpeg", ".png", ".doc", ".docx"];
    if (!allowed.includes(ext)) {
      return cb(new Error("Allowed file types: PDF, JPG, PNG, DOC, DOCX"));
    }
    cb(null, true);
  },
});

const paymentInvoiceUpload = handleMulterUpload(paymentUpload, "paymentDocumentFiles", 20);

function paymentApproveUpload(req, res, next) {
  paymentUpload.fields([{ name: "paymentDocumentFiles", maxCount: 20 }])(req, res, (err) => {
    if (err) {
      const message =
        err.code === "LIMIT_FILE_SIZE"
          ? "Each file must be smaller than 10 MB."
          : err.message || "File upload failed";
      return res.status(400).json({ success: false, message });
    }
    req.files = Array.isArray(req.files?.paymentDocumentFiles)
      ? req.files.paymentDocumentFiles
      : [];
    next();
  });
}

function optionalPaymentUpload(req, res, next) {
  const contentType = String(req.headers["content-type"] || "");
  if (contentType.includes("multipart/form-data")) {
    return paymentApproveUpload(req, res, next);
  }
  req.files = [];
  return next();
}

function approvePaymentUpload(req, res, next) {
  return optionalPaymentUpload(req, res, next);
}

router.get("/ping", (_req, res) => {
  res.json({
    success: true,
    message: "vendor-invoices API ready",
    workflowVersion: 7,
    projectForwardFields: ["projectCodeId", "projectName", "generatedCode", "projectCode"],
    assignProjectRoute: "PUT /:id/assign-project",
    forwardRoute: "POST /:id/forward",
    approveRoute: "POST /:id/approve",
    approvePaymentRoute: "POST /approve-payment/:invoiceId",
    statusApproveRoute: "PUT /:id/status (multipart, status=approved)",
  });
});

router.post(
  "/approve-payment/:invoiceId",
  protect,
  approvePaymentUpload,
  (req, res) => {
    req.params.id = req.params.invoiceId;
    return approveVendorInvoiceWithPayment(req, res);
  }
);

router.get("/accounts", protect, listAccountsVendorInvoices);
router.get("/vertical", protect, listVerticalVendorInvoices);
router.get("/received", protect, listReceivedVendorInvoices);
router.get("/my", protect, listMyVendorInvoices);
router.get("/:id/detail", protect, getVendorInvoiceById);
router.post("/repair-queue", protect, repairAccountsInvoiceQueue);
router.put("/:id/assign-project", protect, assignVendorInvoiceProject);
router.post("/:id/forward", protect, forwardVendorInvoiceToAccounts);
router.post("/:id/approve", protect, approvePaymentUpload, approveVendorInvoiceWithPayment);
router.put("/:id/status", protect, optionalPaymentUpload, updateVendorInvoiceStatus);
router.put("/:id/vertical-review", protect, updateVerticalVendorInvoice);
router.post("/:id/resubmit", protect, invoiceUpload, resubmitVendorInvoice);
router.post("/", protect, invoiceUpload, submitVendorInvoice);

module.exports = router;
module.exports.invoiceUpload = invoiceUpload;
module.exports.paymentInvoiceUpload = paymentInvoiceUpload;
module.exports.paymentApproveUpload = paymentApproveUpload;
module.exports.optionalPaymentUpload = optionalPaymentUpload;
module.exports.approvePaymentUpload = approvePaymentUpload;
