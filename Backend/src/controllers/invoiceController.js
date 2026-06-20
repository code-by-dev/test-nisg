const mongoose = require("mongoose");
const Invoice = require("../models/Invoice");
const { saveFileToMongo, deleteFileFromMongo } = require("../config/multer");
const { deleteFromGridFS } = require("../utils/gridfsUtils");
const { updateProjectRevenue } = require("../utils/revenueCalculator");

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
  const session = await mongoose.startSession();
  try {
    session.startTransaction();

    const { status, remarks, approvalDocFileId, approvalDocFileName } = req.body;
    const changer = (req.user && (req.user.employeeName || req.user.email || req.user._id)) || 'system';
    const historyEntry = { status, by: changer, at: new Date(), remark: remarks };

    let invoice;
    const isApproving = status === 'Approved';

    if (isApproving) {
      // Concurrency protection: atomatically find and update only if status is NOT Approved
      invoice = await Invoice.findOneAndUpdate(
        { _id: req.params.id, status: { $ne: 'Approved' } },
        {
          $set: {
            status: 'Approved',
            remarks: remarks,
            approvedAt: new Date(),
            approvedBy: changer
          },
          $push: { statusHistory: historyEntry }
        },
        { new: true, session }
      );

      // If no document was updated, either the invoice doesn't exist or was already approved
      if (!invoice) {
        // Check if it already exists to return the correct error response
        const existing = await Invoice.findById(req.params.id).session(session);
        if (!existing) {
          await session.abortTransaction();
          session.endSession();
          return res.status(404).json({ success: false, message: "Invoice not found" });
        }
        await session.abortTransaction();
        session.endSession();
        return res.status(409).json({ success: false, message: "Invoice is already approved or status transition is invalid." });
      }

      // If approval succeeded, execute the project revenue update
      await updateProjectRevenue(invoice._id, changer, session);
      console.log(`[updateInvoiceStatus] Revenue updated for invoice ${invoice._id}`);

    } else {
      // For any other status changes (non-Approved)
      invoice = await Invoice.findById(req.params.id).session(session);
      if (!invoice) {
        await session.abortTransaction();
        session.endSession();
        return res.status(404).json({ success: false, message: "Invoice not found" });
      }

      invoice.status = status;
      invoice.remarks = remarks || invoice.remarks;
      if (approvalDocFileId) invoice.approvalDocFileId = approvalDocFileId;
      if (approvalDocFileName) invoice.approvalDocFileName = approvalDocFileName;
      invoice.statusHistory = invoice.statusHistory || [];
      invoice.statusHistory.push(historyEntry);
      await invoice.save({ session });
    }

    await session.commitTransaction();
    session.endSession();
    res.status(200).json({ success: true, invoice });
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    console.error("[updateInvoiceStatus] Transaction failed:", error.message);
    res.status(500).json({ success: false, message: "Server Error", error: error.message });
  }
};

exports.approveInvoice = async (req, res) => {
  // File upload happens outside the transaction (GridFS has its own writes)
  let invoiceFilePath = null;
  let savedFile = null;
  try {
    const { invoiceNumber } = req.body;

    if (req.file) {
      savedFile = await saveFileToMongo(req.file, {
        category: "invoice",
        relatedEntityType: "Invoice",
        relatedEntityId: req.params.id,
      });
      invoiceFilePath = `/api/files/view/${savedFile._id}`;
    }

    if (!invoiceNumber || !invoiceFilePath) {
      return res.status(400).json({ success: false, message: "Invoice number and file are required" });
    }
  } catch (fileErr) {
    console.error("[approveInvoice] File upload failed:", fileErr.message);
    return res.status(500).json({ success: false, message: "File upload failed", error: fileErr.message });
  }

  // Transactional block: invoice status + revenue update
  const session = await mongoose.startSession();
  try {
    session.startTransaction();

    const { invoiceNumber } = req.body;
    const changer = (req.user && (req.user.employeeName || req.user.email || req.user._id)) || 'system';

    // Concurrency protection: atomically find and update only if status is NOT Approved
    const invoice = await Invoice.findOneAndUpdate(
      { _id: req.params.id, status: { $ne: 'Approved' } },
      {
        $set: {
          status: "Approved",
          invoiceNumber: invoiceNumber,
          invoiceFilePath: invoiceFilePath,
          approvedAt: new Date(),
          approvedBy: changer
        },
        $push: {
          statusHistory: { status: 'Approved', by: changer, at: new Date(), remark: '' }
        }
      },
      { new: true, session }
    );

    if (!invoice) {
      // Check if it already exists to return the correct error response
      const existing = await Invoice.findById(req.params.id).session(session);
      await session.abortTransaction();
      session.endSession();

      // Cleanup the uploaded file since the update failed (already approved or not found)
      if (savedFile) {
        try {
          await deleteFromGridFS(savedFile.gridfsId);
          await deleteFileFromMongo(savedFile._id);
          console.log(`[approveInvoice] Cleaned up orphaned file ${savedFile._id} due to concurrent approval or not found`);
        } catch (cleanupErr) {
          console.error("[approveInvoice] Cleanup failed:", cleanupErr.message);
        }
      }

      if (!existing) {
        return res.status(404).json({ success: false, message: "Invoice not found" });
      }
      return res.status(409).json({ success: false, message: "Invoice is already approved or status transition is invalid." });
    }

    // Revenue update: only runs because findOneAndUpdate succeeded (status was Pending/not Approved)
    await updateProjectRevenue(invoice._id, changer, session);
    console.log(`[approveInvoice] Revenue updated for invoice ${invoice._id}`);

    await session.commitTransaction();
    session.endSession();
    res.status(200).json({ success: true, invoice });
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    console.error("[approveInvoice] Transaction failed:", error.message);

    // Cleanup the uploaded file to prevent orphan files
    if (savedFile) {
      try {
        await deleteFromGridFS(savedFile.gridfsId);
        await deleteFileFromMongo(savedFile._id);
        console.log(`[approveInvoice] Cleaned up orphaned file ${savedFile._id} after transaction failure`);
      } catch (cleanupErr) {
        console.error("[approveInvoice] Failed to clean up orphaned file:", cleanupErr.message);
      }
    }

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
