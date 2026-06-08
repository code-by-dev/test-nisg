const Invoice = require("../models/Invoice");
const { saveFileToMongo } = require("../config/multer");

exports.createInvoice = async (req, res) => {
  try {
    const annexureRows = req.body.annexureData ? req.body.annexureData.length : 'undefined';
    console.log(`[createInvoice] projectName="${req.body.projectName}" month="${req.body.month}" annexureData rows=${annexureRows}`);
    const newInvoice = new Invoice(req.body);
    await newInvoice.save();
    console.log(`[createInvoice] Saved invoice _id=${newInvoice._id}, annexureData rows saved=${newInvoice.annexureData ? newInvoice.annexureData.length : 0}`);
    res.status(201).json({ success: true, invoice: newInvoice });
  } catch (error) {
    console.error("[createInvoice] Error:", error.message);
    res.status(500).json({ success: false, message: "Server Error", error: error.message });
  }
};

exports.getInvoices = async (req, res) => {
  try {
    const invoices = await Invoice.find().sort({ createdAt: -1 });
    res.status(200).json({ success: true, invoices });
  } catch (error) {
    res.status(500).json({ success: false, message: "Server Error", error: error.message });
  }
};

exports.getInvoiceById = async (req, res) => {
  try {
    const invoice = await Invoice.findById(req.params.id);
    if (!invoice) return res.status(404).json({ success: false, message: "Invoice not found" });
    res.status(200).json({ success: true, invoice });
  } catch (error) {
    res.status(500).json({ success: false, message: "Server Error", error: error.message });
  }
};

exports.updateInvoiceStatus = async (req, res) => {
  try {
    const { status, remarks, approvalDocFileId, approvalDocFileName } = req.body;
    // Record status change in history
    const changer = (req.user && (req.user.employeeName || req.user.email || req.user._id)) || 'system';
    const historyEntry = { status, by: changer, at: new Date(), remark: remarks };

    const invoice = await Invoice.findById(req.params.id);
    if (!invoice) return res.status(404).json({ success: false, message: "Invoice not found" });

    invoice.status = status;
    invoice.remarks = remarks || invoice.remarks;
    if (approvalDocFileId) invoice.approvalDocFileId = approvalDocFileId;
    if (approvalDocFileName) invoice.approvalDocFileName = approvalDocFileName;
    if (status === 'Approved') {
      invoice.approvedAt = new Date();
      invoice.approvedBy = changer;
    }
    invoice.statusHistory = invoice.statusHistory || [];
    invoice.statusHistory.push(historyEntry);
    await invoice.save();
    if (!invoice) return res.status(404).json({ success: false, message: "Invoice not found" });
    res.status(200).json({ success: true, invoice });
  } catch (error) {
    res.status(500).json({ success: false, message: "Server Error", error: error.message });
  }
};

exports.approveInvoice = async (req, res) => {
  try {
    const { invoiceNumber } = req.body;
    let invoiceFilePath = null;

    // Save file to MongoDB instead of disk
    if (req.file) {
      const savedFile = await saveFileToMongo(req.file, {
        category: "invoice",
        relatedEntityType: "Invoice",
        relatedEntityId: req.params.id,
      });
      invoiceFilePath = `/api/files/view/${savedFile._id}`;
    }

    if (!invoiceNumber || !invoiceFilePath) {
      return res.status(400).json({ success: false, message: "Invoice number and file are required" });
    }

    const invoice = await Invoice.findById(req.params.id);
    if (!invoice) return res.status(404).json({ success: false, message: "Invoice not found" });

    invoice.status = "Approved";
    invoice.invoiceNumber = invoiceNumber;
    invoice.invoiceFilePath = invoiceFilePath;
    invoice.statusHistory = invoice.statusHistory || [];
    invoice.statusHistory.push({ status: 'Approved', by: (req.user && (req.user.employeeName || req.user.email || req.user._id)) || 'system', at: new Date(), remark: '' });
    await invoice.save();

    if (!invoice) return res.status(404).json({ success: false, message: "Invoice not found" });
    res.status(200).json({ success: true, invoice });
  } catch (error) {
    res.status(500).json({ success: false, message: "Server Error", error: error.message });
  }
};

// Update invoice content (used by invoice creator to edit & resubmit)
exports.updateInvoice = async (req, res) => {
  try {
    const invoice = await Invoice.findById(req.params.id);
    if (!invoice) return res.status(404).json({ success: false, message: "Invoice not found" });

    // Only allow updating invoice fields (not status directly here)
    const updatable = [
      'month', 'projectName', 'projectId', 'ctc', 'salaryBilled', 'adminFee', 'gst', 'totalAmount',
      'description', 'invoiceNo', 'invoiceDate', 'invoiceMonth', 'to', 'managementFeesAmount', 'otherAmount', 'otherAmountDesc',
      'subTotal', 'cgst', 'sgst', 'total', 'bankDetails', 'bankAccountName', 'bankAccountNo', 'bankIfsc', 'bankName',
      'regCin', 'regPan', 'regGstn', 'regStateCode', 'regHsnSac', 'annexureData'
    ];

    updatable.forEach(k => {
      if (req.body[k] !== undefined) invoice[k] = req.body[k];
    });

    // When user resubmits, reset status to pending and clear remarks
    invoice.status = 'pending';
    invoice.remarks = '';
    invoice.statusHistory = invoice.statusHistory || [];
    invoice.statusHistory.push({ status: 'Returned/Resubmitted', by: (req.user && (req.user.employeeName || req.user.email || req.user._id)) || 'user', at: new Date(), remark: 'Resubmitted after edit' });

    await invoice.save();
    res.status(200).json({ success: true, invoice });
  } catch (error) {
    res.status(500).json({ success: false, message: "Server Error", error: error.message });
  }
};
