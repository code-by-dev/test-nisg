const InvoiceDetail = require("../models/InvoiceDetail");

// POST /api/invoice-details  — create a new record
exports.createInvoiceDetail = async (req, res) => {
  try {
    const {
      projectName,
      invoiceNo, invoiceDate, invoiceMonth,
      toName, toDesignation, toAddress1, toAddress2,
      gstNo, state, ref,
    } = req.body;

    const record = await InvoiceDetail.create({
      projectName,
      invoiceNo,
      invoiceDate,
      invoiceMonth,
      toName,
      toDesignation,
      toAddress1,
      toAddress2,
      gstNo: gstNo ? String(gstNo).toUpperCase() : undefined,
      state,
      ref,
      submittedBy:      req.user?.employeeName || "",
      submittedByEmail: req.user?.email || "",
    });

    res.status(201).json({ success: true, invoiceDetail: record });
  } catch (err) {
    console.error("[invoiceDetails] create:", err);
    res.status(500).json({ success: false, message: err.message });
  }
};

// GET /api/invoice-details  — list all (for the logged-in user's company)
exports.getInvoiceDetails = async (req, res) => {
  try {
    const records = await InvoiceDetail.find().sort({ createdAt: -1 }).lean();
    res.json({ success: true, invoiceDetails: records });
  } catch (err) {
    console.error("[invoiceDetails] list:", err);
    res.status(500).json({ success: false, message: err.message });
  }
};
