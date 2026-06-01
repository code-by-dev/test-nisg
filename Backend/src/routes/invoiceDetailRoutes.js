const express = require("express");
const router = express.Router();
const ctrl = require("../controllers/invoiceDetailController");

router.post("/", ctrl.createInvoiceDetail);
router.get("/", ctrl.getInvoiceDetails);

module.exports = router;
