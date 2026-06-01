const express = require("express");
const router = express.Router();
const invoiceController = require("../controllers/invoiceController");

const multer = require("multer");

// Memory storage — files go to MongoDB, not disk
const storage = multer.memoryStorage();
const upload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024 } });

router.post("/", invoiceController.createInvoice);
router.get("/", invoiceController.getInvoices);
router.get("/:id", invoiceController.getInvoiceById);
router.patch("/:id/status", invoiceController.updateInvoiceStatus);
router.post("/:id/approve", upload.single("invoiceFile"), invoiceController.approveInvoice);

module.exports = router;
