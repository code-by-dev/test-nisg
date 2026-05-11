const Invoice = require("../models/Invoice");

exports.createInvoice = async (req, res) => {
  try {
    const newInvoice = new Invoice(req.body);
    await newInvoice.save();
    res.status(201).json({ success: true, invoice: newInvoice });
  } catch (error) {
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

exports.updateInvoiceStatus = async (req, res) => {
  try {
    const { status, remarks } = req.body;
    const invoice = await Invoice.findByIdAndUpdate(
      req.params.id,
      { status, remarks },
      { new: true }
    );
    if (!invoice) return res.status(404).json({ success: false, message: "Invoice not found" });
    res.status(200).json({ success: true, invoice });
  } catch (error) {
    res.status(500).json({ success: false, message: "Server Error", error: error.message });
  }
};

exports.approveInvoice = async (req, res) => {
  try {
    const { invoiceNumber } = req.body;
    const invoiceFilePath = req.file ? `uploads/invoices/${req.file.filename}` : null;

    if (!invoiceNumber || !invoiceFilePath) {
      return res.status(400).json({ success: false, message: "Invoice number and file are required" });
    }

    const invoice = await Invoice.findByIdAndUpdate(
      req.params.id,
      { 
        status: "Approved", 
        invoiceNumber, 
        invoiceFilePath 
      },
      { new: true }
    );

    if (!invoice) return res.status(404).json({ success: false, message: "Invoice not found" });
    res.status(200).json({ success: true, invoice });
  } catch (error) {
    res.status(500).json({ success: false, message: "Server Error", error: error.message });
  }
};
