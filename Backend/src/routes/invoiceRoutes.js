const express = require("express");
const router = express.Router();
const invoiceController = require("../controllers/invoiceController");
const { protect } = require("../middleware/auth");
const { authorizeRole } = require("../middleware/authorizeRole");

const multer = require("multer");

// Memory storage — files go to MongoDB, not disk
const storage = multer.memoryStorage();
const upload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024 } });

router.post("/", protect, invoiceController.createInvoice);
router.get("/", protect, invoiceController.getInvoices);
router.get("/:id", protect, invoiceController.getInvoiceById);
// Only Accounts role can change status or approve
router.patch("/:id/status", protect, authorizeRole('Accounts'), invoiceController.updateInvoiceStatus);
router.post("/:id/approve", protect, authorizeRole('Accounts'), upload.single("invoiceFile"), invoiceController.approveInvoice);

// Allow creator to update invoice (resubmit) — authenticated users
router.patch("/:id", protect, invoiceController.updateInvoice);

module.exports = router;
