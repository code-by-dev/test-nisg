const express = require("express");
const router = express.Router();
const invoiceController = require("../controllers/invoiceController");
// const authMiddleware = require("../middleware/authMiddleware"); // Optional auth if needed

const multer = require("multer");
const path = require("path");

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, "uploads/invoices/");
  },
  filename: (req, file, cb) => {
    cb(null, `invoice_${Date.now()}${path.extname(file.originalname)}`);
  }
});
const upload = multer({ storage });

router.post("/", invoiceController.createInvoice);
router.get("/", invoiceController.getInvoices);
router.patch("/:id/status", invoiceController.updateInvoiceStatus);
router.post("/:id/approve", upload.single("invoiceFile"), invoiceController.approveInvoice);

module.exports = router;
