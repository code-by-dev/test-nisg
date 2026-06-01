const mongoose = require("mongoose");
const VendorInvoice = require("../models/VendorInvoice");
const VendorRegistration = require("../models/VendorRegistration");
const ProjectCode = require("../models/ProjectCode");

const ACCOUNTS_QUEUE_STATUSES = ["forwarded", "approved", "returned_to_vertical", "rejected"];

function isVendorUser(user) {
  return (
    user?.employeeType === "Vendor" ||
    (Array.isArray(user?.roles) && user.roles.includes("Vendor"))
  );
}

function isAccountsUser(user) {
  const allowed = ["Accounts", "Admin", "System Admin", "HR Admin"];
  if (allowed.includes(user?.employeeType)) return true;
  return Array.isArray(user?.roles) && user.roles.some((r) => allowed.includes(r));
}

function isVerticalAdminUser(user) {
  const allowed = ["Vertical Admin", "Vertical Head", "Admin", "System Admin"];
  if (allowed.includes(user?.employeeType)) return true;
  return Array.isArray(user?.roles) && user.roles.some((r) => allowed.includes(r));
}

function getVerticalForwardRemarks(invoice) {
  if (!invoice) return "";
  const forward = String(invoice.verticalForwardRemarks || "").trim();
  if (forward) return forward;
  const status = normalizeInvoiceStatus(invoice.status, invoice);
  if (status === "returned") return "";
  return String(invoice.verticalRemarks || "").trim();
}

function sanitizeInvoiceForVendor(invoice) {
  if (!invoice) return invoice;
  const out = { ...invoice };
  const status = String(out.status || "").trim().toLowerCase();
  if (status !== "returned") {
    out.verticalRemarks = "";
  }
  delete out.verticalForwardRemarks;
  return out;
}

function normalizeInvoiceStatus(status, inv) {
  const s = String(status || "").trim().toLowerCase();
  if (s === "pending" && inv?.verticalReviewedAt) return "forwarded";
  if (s === "pending_vertical" && inv?.verticalReviewedAt) return "forwarded";
  if (s === "pending") return "pending_vertical";
  if (s === "rejected") return "returned_to_vertical";
  return s;
}

function invoiceCanBeApproved(invoice) {
  if (!invoice) return false;
  return normalizeInvoiceStatus(invoice.status, invoice) === "forwarded";
}

function isAccountsReturnedToVertical(invoice) {
  if (!invoice) return false;
  const raw = String(invoice.status || "").trim().toLowerCase();
  if (raw === "forwarded" || raw === "approved") return false;
  if (["returned_to_vertical", "rejected"].includes(raw)) return true;
  return false;
}

function isLegacyVendorResubmittedPending(invoice) {
  const created = invoice.createdAt ? new Date(invoice.createdAt).getTime() : 0;
  const updated = invoice.updatedAt ? new Date(invoice.updatedAt).getTime() : 0;
  if (!created || !updated || updated - created < 120000) return false;
  return true;
}

function isVendorResubmittedPending(invoice) {
  if (!invoice) return false;
  const raw = String(invoice.status || "").trim().toLowerCase();
  if (!["pending_vertical", "pending"].includes(raw)) return false;
  if (isAccountsReturnedToVertical(invoice)) return false;
  if (invoice.vendorResubmittedAt) return true;
  if (invoice.returnedToVendorByVertical) return true;
  return isLegacyVendorResubmittedPending(invoice);
}

async function backfillAssignedProjectSnapshots(invoices) {
  const needs = invoices.filter((inv) => {
    const fields = getInvoiceProjectFields(inv);
    const hasLive = !!fields.projectName || !!fields.projectCodeId;
    const hasAssigned =
      !!String(inv.assignedProjectName || "").trim() || !!inv.assignedProjectCodeId;
    return hasLive && !hasAssigned;
  });
  if (!needs.length) return;
  await Promise.all(
    needs.map((inv) => {
      const fields = getInvoiceProjectFields(inv);
      return VendorInvoice.updateOne(
        { _id: inv._id },
        {
          $set: {
            assignedProjectCodeId: fields.projectCodeId,
            assignedProjectName: fields.projectName,
            assignedProjectCode: fields.generatedCode,
          },
        }
      );
    })
  );
}

function verticalDisplayStatus(invoice) {
  if (isAccountsReturnedToVertical(invoice)) return "returned_to_vertical";
  if (isVendorResubmittedPending(invoice)) return "vendor_resubmitted";
  return normalizeInvoiceStatus(invoice.status, invoice);
}

function invoiceCanBeReturnedToVertical(invoice) {
  if (!invoice) return false;
  return normalizeInvoiceStatus(invoice.status, invoice) === "forwarded";
}

function pickProjectFieldsFromCode(doc) {
  if (!doc) return { projectName: "", generatedCode: "" };
  return {
    projectName: String(
      doc.projectName || doc["Project Name"] || doc.project_name || ""
    ).trim(),
    generatedCode: String(
      doc.generatedCode || doc["Project Code"] || doc.projectCode || ""
    ).trim(),
  };
}

function applyProjectFieldsToInvoice(inv, fields) {
  if (!inv || !fields) return inv;
  if (fields.projectName) inv.projectName = fields.projectName;
  if (fields.generatedCode) inv.generatedCode = fields.generatedCode;
  return inv;
}

function normalizeInvoiceProjectFields(inv) {
  if (!inv) return inv;
  const out = { ...inv };
  const fields = getInvoiceProjectFields(out);
  if (fields.projectName) out.projectName = fields.projectName;
  if (fields.generatedCode) {
    out.generatedCode = fields.generatedCode;
    out.projectCode = fields.generatedCode;
  }
  if (fields.projectCodeId && !out.projectCodeId) {
    out.projectCodeId = fields.projectCodeId;
  }
  if (!String(out.assignedProjectName || "").trim() && fields.projectName) {
    out.assignedProjectName = fields.projectName;
  }
  if (!String(out.assignedProjectCode || "").trim() && fields.generatedCode) {
    out.assignedProjectCode = fields.generatedCode;
  }
  if (!out.assignedProjectCodeId && fields.projectCodeId) {
    out.assignedProjectCodeId = fields.projectCodeId;
  }
  return out;
}

function buildProjectDbPayload(projectFields) {
  const code = String(projectFields.generatedCode || "").trim();
  const projectName = String(projectFields.projectName || "").trim();
  const projectCodeId = projectFields.projectCodeId
    ? new mongoose.Types.ObjectId(String(projectFields.projectCodeId))
    : null;
  return {
    projectCodeId,
    projectName,
    generatedCode: code,
    projectCode: code,
    assignedProjectCodeId: projectCodeId,
    assignedProjectName: projectName,
    assignedProjectCode: code,
  };
}

function getInvoiceProjectFields(invoice) {
  if (!invoice) {
    return {
      projectCodeId: null,
      projectName: "",
      generatedCode: "",
      projectCode: "",
    };
  }
  const projectName = String(
    invoice.projectName ||
      invoice.assignedProjectName ||
      invoice["Project Name"] ||
      ""
  ).trim();
  const generatedCode = String(
    invoice.generatedCode ||
      invoice.assignedProjectCode ||
      invoice.projectCode ||
      invoice["Project Code"] ||
      ""
  ).trim();
  const projectCodeId =
    invoice.projectCodeId || invoice.assignedProjectCodeId || null;
  return {
    projectCodeId,
    projectName,
    generatedCode,
    projectCode: generatedCode,
  };
}

function applyPreservedProjectFields(invoice, preserved) {
  if (!preserved || !invoice) return;
  if (preserved.projectCodeId) invoice.projectCodeId = preserved.projectCodeId;
  if (preserved.projectName) invoice.projectName = preserved.projectName;
  if (preserved.generatedCode) {
    invoice.generatedCode = preserved.generatedCode;
    invoice.projectCode = preserved.generatedCode;
  }
  if (preserved.assignedProjectCodeId) {
    invoice.assignedProjectCodeId = preserved.assignedProjectCodeId;
  }
  if (preserved.assignedProjectName) {
    invoice.assignedProjectName = preserved.assignedProjectName;
  }
  if (preserved.assignedProjectCode) {
    invoice.assignedProjectCode = preserved.assignedProjectCode;
  }
}

async function persistInvoiceProjectFields(invoice, projectFields, extraSet = {}, unsetFields = {}) {
  const payload = { ...buildProjectDbPayload(projectFields), ...extraSet };
  const update = { $set: payload };
  if (unsetFields && Object.keys(unsetFields).length) {
    update.$unset = unsetFields;
  }
  const updated = await VendorInvoice.findByIdAndUpdate(invoice._id, update, {
    new: true,
    runValidators: false,
  }).lean();
  return updated || { ...invoice.toObject?.(), ...payload };
}

async function buildProjectCodeLookupCache() {
  const projects = await ProjectCode.find().lean();
  const byId = new Map();
  const byName = new Map();
  const byCode = new Map();

  for (const p of projects) {
    const fields = pickProjectFieldsFromCode(p);
    if (!fields.projectName) continue;
    const entry = {
      projectCodeId: p._id,
      projectName: fields.projectName,
      generatedCode: fields.generatedCode,
    };
    byId.set(String(p._id), entry);
    byName.set(fields.projectName.toLowerCase(), entry);
    if (fields.generatedCode) {
      byCode.set(fields.generatedCode.toLowerCase(), entry);
    }
  }

  return { byId, byName, byCode };
}

function inferProjectFromRemarks(remarks, cache) {
  const text = String(remarks || "").toLowerCase().trim();
  if (!text || text.length < 3) return null;

  const nameMatches = [...cache.byName.entries()]
    .filter(([key]) => key.length >= 4 && text.includes(key))
    .sort((a, b) => b[0].length - a[0].length);
  if (nameMatches.length) return nameMatches[0][1];

  const codeMatches = [...cache.byCode.entries()]
    .filter(([key]) => key.length >= 3 && text.includes(key))
    .sort((a, b) => b[0].length - a[0].length);
  if (codeMatches.length) return codeMatches[0][1];

  return null;
}

function toPublicInvoiceDto(inv) {
  if (!inv) return inv;
  const n = normalizeInvoiceProjectFields(inv);
  const code = String(n.generatedCode || n.projectCode || "").trim();
  const name = String(n.projectName || "").trim();
  const paymentApprovalRemarks = getPaymentApprovalRemarks(n);
  return {
    ...n,
    projectName: name,
    generatedCode: code,
    projectCode: code,
    paymentApprovalRemarks,
    accountsApprovalRemarks: paymentApprovalRemarks,
  };
}

function invoiceInAccountsQueue(invoice) {
  if (!invoice) return false;
  const raw = String(invoice.status || "").toLowerCase();
  if (ACCOUNTS_QUEUE_STATUSES.includes(raw)) return true;
  if (
    ["pending", "pending_vertical"].includes(raw) &&
    invoice.verticalReviewedAt
  ) {
    return true;
  }
  return false;
}

async function enrichVendorInvoices(invoices) {
  if (!Array.isArray(invoices) || !invoices.length) return [];

  const normalized = invoices.map(normalizeInvoiceProjectFields);
  const needsInference = normalized.some(
    (inv) =>
      !String(inv.projectName || "").trim() ||
      !(String(inv.generatedCode || inv.projectCode || "").trim() && inv.projectCodeId)
  );

  const ids = [
    ...new Set(
      normalized
        .map((inv) => inv.projectCodeId)
        .filter(Boolean)
        .map((id) => String(id))
    ),
  ];

  const projectsById = new Map();
  if (ids.length) {
    const projects = await ProjectCode.find({ _id: { $in: ids } }).lean();
    projects.forEach((p) => projectsById.set(String(p._id), p));
  }

  const namesNeedingLookup = [
    ...new Set(
      normalized
        .filter((inv) => {
          const name = String(inv.projectName || "").trim();
          const code = String(inv.generatedCode || inv.projectCode || "").trim();
          return name && !code;
        })
        .map((inv) => String(inv.projectName).trim())
    ),
  ];

  const projectsByName = new Map();
  if (namesNeedingLookup.length) {
    const orName = namesNeedingLookup.map((name) => ({
      projectName: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i"),
    }));
    const byNameDocs = await ProjectCode.find({ $or: orName }).lean();
    byNameDocs.forEach((p) => {
      const fields = pickProjectFieldsFromCode(p);
      if (fields.projectName) {
        projectsByName.set(fields.projectName.toLowerCase(), p);
      }
    });
  }

  const remarkCache = needsInference ? await buildProjectCodeLookupCache() : null;
  const persistQueue = [];

  const enriched = normalized.map((inv) => {
    const out = { ...inv };
    const beforeName = String(out.projectName || "").trim();
    const beforeCode = String(out.generatedCode || out.projectCode || "").trim();

    if (out.projectCodeId) {
      const project = projectsById.get(String(out.projectCodeId));
      const fields = pickProjectFieldsFromCode(project);
      applyProjectFieldsToInvoice(out, fields);
    }

    const nameKey = String(out.projectName || "").trim().toLowerCase();
    if (nameKey && (!out.generatedCode || !out.projectCode)) {
      const project = projectsByName.get(nameKey);
      if (project) {
        const fields = pickProjectFieldsFromCode(project);
        applyProjectFieldsToInvoice(out, fields);
        if (!out.projectCodeId && project._id) {
          out.projectCodeId = project._id;
        }
      }
    }

    if (
      remarkCache &&
      (!String(out.projectName || "").trim() ||
        !String(out.generatedCode || out.projectCode || "").trim())
    ) {
      const inferred = inferProjectFromRemarks(
        getVerticalForwardRemarks(out) || out.verticalRemarks,
        remarkCache
      );
      if (inferred) {
        if (!out.projectCodeId && inferred.projectCodeId) {
          out.projectCodeId = inferred.projectCodeId;
        }
        applyProjectFieldsToInvoice(out, inferred);
      }
    }

    const afterName = String(out.projectName || "").trim();
    const afterCode = String(out.generatedCode || out.projectCode || "").trim();
    if (
      out._id &&
      afterName &&
      (!beforeName || !beforeCode) &&
      (afterName !== beforeName || afterCode !== beforeCode)
    ) {
      persistQueue.push({
        _id: out._id,
        projectCodeId: out.projectCodeId,
        projectName: afterName,
        generatedCode: afterCode,
      });
    }

    return toPublicInvoiceDto(out);
  });

  if (persistQueue.length) {
    try {
      await Promise.all(
        persistQueue.map((row) =>
          VendorInvoice.updateOne(
            { _id: row._id },
            { $set: buildProjectDbPayload(row) }
          )
        )
      );
    } catch (persistErr) {
      console.warn("enrichVendorInvoices persist skipped:", persistErr.message);
    }
  }

  return enriched;
}

function parseNumber(value) {
  const num = Number(String(value ?? "").replace(/,/g, "").trim());
  return Number.isFinite(num) ? num : NaN;
}

function parseTypesOfService(body) {
  let typesOfService = [];
  try {
    const raw = body.typesOfService;
    if (typeof raw === "string") {
      typesOfService = raw.startsWith("[")
        ? JSON.parse(raw)
        : raw.split(",").map((s) => s.trim()).filter(Boolean);
    } else if (Array.isArray(raw)) {
      typesOfService = raw.map((s) => String(s).trim()).filter(Boolean);
    }
  } catch {
    typesOfService = [];
  }
  if (!typesOfService.length && body.typeOfService) {
    typesOfService = [String(body.typeOfService).trim()].filter(Boolean);
  }
  return typesOfService;
}

function parseDocumentNames(body) {
  try {
    const raw = body.documentNames;
    return typeof raw === "string" ? JSON.parse(raw) : Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function buildDocumentsFromUpload(req, documentNames, uploadSubdir = "vendor_invoices") {
  const files = Array.isArray(req.files) ? req.files : [];
  return files.map((file, index) => ({
    documentName: String(documentNames[index] || file.originalname || `Document ${index + 1}`).trim(),
    filePath: `uploads/${uploadSubdir}/${file.filename}`,
    originalFileName: file.originalname || "",
  }));
}

function parsePaymentDocumentNames(body) {
  try {
    const raw = body.paymentDocumentNames;
    return typeof raw === "string" ? JSON.parse(raw) : Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function bodyFieldAsString(value) {
  if (Array.isArray(value)) return String(value[0] || "").trim();
  return String(value ?? "").trim();
}

function parsePaymentApprovalRemarks(body) {
  const src = body || {};
  return (
    bodyFieldAsString(src.paymentApprovalRemarks) ||
    bodyFieldAsString(src.accountsApprovalRemarks) ||
    bodyFieldAsString(src.invPayRemarks) ||
    bodyFieldAsString(src.approvalRemarks) ||
    ""
  );
}

function getPaymentApprovalRemarks(invoice) {
  if (!invoice) return "";
  const dedicated =
    bodyFieldAsString(invoice.paymentApprovalRemarks) ||
    bodyFieldAsString(invoice.accountsApprovalRemarks);
  if (dedicated) return dedicated;
  if (normalizeInvoiceStatus(invoice.status, invoice) === "approved") {
    return bodyFieldAsString(invoice.remarks);
  }
  return "";
}

function getAccountsReturnRemarks(invoice) {
  if (!invoice) return "";
  if (normalizeInvoiceStatus(invoice.status, invoice) === "approved") return "";
  return bodyFieldAsString(invoice.remarks);
}

function validatePaymentApprovalPayload(body, files) {
  const utrNumber = String(body.utrNumber || "").trim();
  const paymentDate = String(body.paymentDate || "").trim();
  const paymentAmount = parseNumber(body.paymentAmount);
  const incomeTaxDeducted = parseNumber(body.incomeTaxDeducted);
  const gstDeducted = parseNumber(body.gstDeducted);
  const paymentApprovalRemarks = parsePaymentApprovalRemarks(body);

  if (!utrNumber) {
    return { error: "UTR number is required" };
  }
  if (!paymentDate) {
    return { error: "Payment date is required" };
  }
  if (Number.isNaN(paymentAmount) || paymentAmount < 0) {
    return { error: "Valid payment amount is required" };
  }
  if (Number.isNaN(incomeTaxDeducted) || incomeTaxDeducted < 0) {
    return { error: "Valid income tax deducted amount is required" };
  }
  if (Number.isNaN(gstDeducted) || gstDeducted < 0) {
    return { error: "Valid GST deducted amount is required" };
  }

  const documentNames = parsePaymentDocumentNames(body);
  const paymentDocuments = buildDocumentsFromUpload(
    { files },
    documentNames,
    "vendor_invoice_payments"
  );

  return {
    utrNumber,
    paymentDate,
    paymentAmount,
    incomeTaxDeducted,
    gstDeducted,
    paymentApprovalRemarks,
    paymentDocuments,
  };
}

async function validateInvoicePayload(body, vendor, reqFiles) {
  const invoiceDate = String(body.invoiceDate || "").trim();
  const periodOfService = String(body.periodOfService || "").trim();
  const amountWithoutGst = parseNumber(body.amountWithoutGst);
  const gstAmount = parseNumber(body.gstAmount);
  const totalAmount = parseNumber(body.totalAmount);
  const typesOfService = parseTypesOfService(body);

  if (!invoiceDate) {
    return { error: "Invoice date is required" };
  }
  if (!periodOfService) {
    return { error: "Period of service is required" };
  }
  if (!typesOfService.length) {
    return { error: "Select at least one type of service" };
  }
  if ([amountWithoutGst, gstAmount, totalAmount].some((n) => Number.isNaN(n))) {
    return { error: "Invalid invoice amount values" };
  }

  const allowedServices = (vendor.servicesProvided || []).map((s) => String(s).trim());
  if (allowedServices.length) {
    const invalid = typesOfService.filter((s) => !allowedServices.includes(s));
    if (invalid.length) {
      return {
        error: "One or more selected services are not registered for this vendor",
      };
    }
  }

  const documentNames = parseDocumentNames(body);
  const documents = buildDocumentsFromUpload({ files: reqFiles }, documentNames);

  if (!documents.length) {
    return { error: "At least one document must be uploaded" };
  }
  if (documents.find((d) => !d.documentName)) {
    return { error: "Each uploaded document must have a name" };
  }

  return {
    invoiceDate,
    periodOfService,
    amountWithoutGst,
    gstAmount,
    totalAmount,
    typesOfService,
    documents,
  };
}

async function submitVendorInvoice(req, res) {
  try {
    if (!isVendorUser(req.user)) {
      return res.status(403).json({
        success: false,
        message: "Only vendor users can submit invoices",
      });
    }

    if (!req.user.vendorRegistrationId) {
      return res.status(400).json({
        success: false,
        message: "No vendor registration linked to this account",
      });
    }

    const vendor = await VendorRegistration.findById(req.user.vendorRegistrationId);
    if (!vendor) {
      return res.status(404).json({
        success: false,
        message: "Vendor registration not found",
      });
    }

    if (vendor.status !== "approved") {
      return res.status(403).json({
        success: false,
        message: "Invoice submission is available only after vendor approval",
      });
    }

    const validated = await validateInvoicePayload(req.body || {}, vendor, req.files);
    if (validated.error) {
      return res.status(400).json({ success: false, message: validated.error });
    }

    const invoice = await VendorInvoice.create({
      vendorRegistrationId: vendor._id,
      firmServiceProvider: vendor.firmServiceProvider || "",
      ownerName: vendor.ownerName || "",
      invoiceDate: validated.invoiceDate,
      amountWithoutGst: validated.amountWithoutGst,
      gstAmount: validated.gstAmount,
      totalAmount: validated.totalAmount,
      periodOfService: validated.periodOfService,
      typesOfService: validated.typesOfService,
      typeOfService: validated.typesOfService.join(", "),
      documents: validated.documents,
      submittedBy: req.user.employeeName || "",
      submittedByEmail: req.user.email || "",
      vendorRemarks: String(req.body?.vendorRemarks || "").trim(),
      status: "pending_vertical",
    });

    const payload = invoice.toObject ? invoice.toObject() : invoice;
    return res.status(201).json({
      success: true,
      invoice: {
        _id: payload._id,
        invoiceDate: payload.invoiceDate,
        totalAmount: payload.totalAmount,
        status: payload.status,
      },
    });
  } catch (err) {
    console.error("submitVendorInvoice error:", err);
    return res.status(500).json({
      success: false,
      message: err.message || "Failed to submit invoice",
    });
  }
}

async function resubmitVendorInvoice(req, res) {
  try {
    if (!isVendorUser(req.user)) {
      return res.status(403).json({
        success: false,
        message: "Only vendor users can resubmit invoices",
      });
    }

    if (!req.user.vendorRegistrationId) {
      return res.status(400).json({
        success: false,
        message: "No vendor registration linked to this account",
      });
    }

    const invoice = await VendorInvoice.findById(req.params.id);
    if (!invoice) {
      return res.status(404).json({ success: false, message: "Invoice not found" });
    }

    if (!invoice.vendorRegistrationId.equals(req.user.vendorRegistrationId)) {
      return res.status(403).json({ success: false, message: "Not allowed to update this invoice" });
    }

    const currentStatus = normalizeInvoiceStatus(invoice.status, invoice);
    if (currentStatus !== "returned") {
      return res.status(400).json({
        success: false,
        message: "Only returned invoices can be edited and resubmitted",
      });
    }

    const vendor = await VendorRegistration.findById(req.user.vendorRegistrationId);
    if (!vendor) {
      return res.status(404).json({ success: false, message: "Vendor registration not found" });
    }

    const preservedProject = {
      ...getInvoiceProjectFields(invoice),
      assignedProjectCodeId: invoice.assignedProjectCodeId || invoice.projectCodeId || null,
      assignedProjectName: String(invoice.assignedProjectName || invoice.projectName || "").trim(),
      assignedProjectCode: String(
        invoice.assignedProjectCode ||
          invoice.generatedCode ||
          invoice.projectCode ||
          ""
      ).trim(),
    };

    const validated = await validateInvoicePayload(req.body || {}, vendor, req.files);
    if (validated.error) {
      return res.status(400).json({ success: false, message: validated.error });
    }

    invoice.invoiceDate = validated.invoiceDate;
    invoice.periodOfService = validated.periodOfService;
    invoice.amountWithoutGst = validated.amountWithoutGst;
    invoice.gstAmount = validated.gstAmount;
    invoice.totalAmount = validated.totalAmount;
    invoice.typesOfService = validated.typesOfService;
    invoice.typeOfService = validated.typesOfService.join(", ");
    invoice.documents = validated.documents;
    invoice.vendorRemarks = String(req.body?.vendorRemarks || "").trim();
    invoice.status = "pending_vertical";
    invoice.verticalRemarks = "";
    invoice.verticalReviewedBy = "";
    invoice.verticalReviewedAt = undefined;
    invoice.returnedToVendorByVertical = true;
    invoice.vendorResubmittedAt = new Date();
    applyPreservedProjectFields(invoice, preservedProject);
    await invoice.save();

    const [enriched] = await enrichVendorInvoices([invoice.toObject()]);
    const out = enriched || invoice;
    return res.json({
      success: true,
      invoice: sanitizeInvoiceForVendor(out),
    });
  } catch (err) {
    console.error("resubmitVendorInvoice error:", err);
    return res.status(500).json({
      success: false,
      message: err.message || "Failed to resubmit invoice",
    });
  }
}

async function listMyVendorInvoices(req, res) {
  try {
    if (!isVendorUser(req.user)) {
      return res.status(403).json({
        success: false,
        message: "Only vendor users can view invoices",
      });
    }

    if (!req.user.vendorRegistrationId) {
      return res.json({ success: true, invoices: [] });
    }

    const invoices = await VendorInvoice.find({
      vendorRegistrationId: req.user.vendorRegistrationId,
    })
      .sort({ createdAt: -1 })
      .lean();

    const enriched = await enrichVendorInvoices(invoices);
    return res.json({
      success: true,
      invoices: enriched.map(sanitizeInvoiceForVendor),
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: err.message || "Failed to fetch invoices",
    });
  }
}

async function listVerticalVendorInvoices(req, res) {
  try {
    if (!isVerticalAdminUser(req.user)) {
      return res.status(403).json({
        success: false,
        message: "Only vertical admin users can view vendor invoices",
      });
    }

    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({
        success: false,
        message:
          "Database is not connected. Restart the backend (cd Backend && npm run dev) and check MONGO_URI in .env",
      });
    }

    const invoices = await VendorInvoice.find({})
      .sort({ createdAt: -1 })
      .lean();

    const enriched = await enrichVendorInvoices(invoices);
    await backfillAssignedProjectSnapshots(enriched);
    const withDisplayStatus = enriched.map((inv) => {
      const normalized = normalizeInvoiceProjectFields(inv);
      return {
        ...normalized,
        displayStatus: verticalDisplayStatus(normalized),
      };
    });

    const legacyResubmitIds = withDisplayStatus
      .filter(
        (inv) =>
          inv.displayStatus === "vendor_resubmitted" &&
          !inv.returnedToVendorByVertical &&
          !inv.vendorResubmittedAt
      )
      .map((inv) => inv._id);
    if (legacyResubmitIds.length) {
      VendorInvoice.updateMany(
        { _id: { $in: legacyResubmitIds } },
        {
          $set: {
            returnedToVendorByVertical: true,
            vendorResubmittedAt: new Date(),
          },
        }
      ).catch((err) => console.warn("legacy vendor resubmit backfill:", err.message));
    }

    return res.json({ success: true, invoices: withDisplayStatus });
  } catch (err) {
    console.error("listVerticalVendorInvoices error:", err);
    return res.status(500).json({
      success: false,
      message: err.message || "Failed to fetch vendor invoices",
    });
  }
}

function accountsInvoiceQuery() {
  return {
    $or: [
      { status: { $in: ACCOUNTS_QUEUE_STATUSES } },
      {
        status: { $in: ["pending", "pending_vertical"] },
        verticalReviewedAt: { $exists: true, $ne: null },
      },
    ],
  };
}

async function listAccountsVendorInvoices(req, res) {
  try {
    if (!isAccountsUser(req.user)) {
      return res.status(403).json({
        success: false,
        message: "Only accounts users can view this invoice queue",
      });
    }

    const invoices = await VendorInvoice.find(accountsInvoiceQuery())
      .sort({ createdAt: -1 })
      .lean();

    return res.json({ success: true, invoices: await enrichVendorInvoices(invoices) });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: err.message || "Failed to fetch vendor invoices",
    });
  }
}

async function getVendorInvoiceById(req, res) {
  try {
    const isAccounts = isAccountsUser(req.user);
    const isVertical = isVerticalAdminUser(req.user);
    if (!isAccounts && !isVertical) {
      return res.status(403).json({ success: false, message: "Not allowed to view this invoice" });
    }

    const invoice = await VendorInvoice.findById(req.params.id).lean();
    if (!invoice) {
      return res.status(404).json({ success: false, message: "Invoice not found" });
    }

    if (isAccounts && !invoiceInAccountsQueue(invoice)) {
      const status = normalizeInvoiceStatus(invoice.status, invoice);
      if (status !== "approved") {
        return res.status(403).json({
          success: false,
          message: "Invoice not in accounts queue",
        });
      }
    }

    const [enriched] = await enrichVendorInvoices([invoice]);
    const normalized = normalizeInvoiceProjectFields(enriched);
    const displayStatus = isVertical ? verticalDisplayStatus(normalized) : undefined;
    return res.json({
      success: true,
      invoice: displayStatus ? { ...normalized, displayStatus } : normalized,
      status: normalizeInvoiceStatus(normalized.status, normalized),
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: err.message || "Failed to fetch invoice",
    });
  }
}

async function listReceivedVendorInvoices(req, res) {
  try {
    const scope = String(req.query.scope || "").trim().toLowerCase();
    if (isVerticalAdminUser(req.user) && scope !== "accounts") {
      return listVerticalVendorInvoices(req, res);
    }
    if (isAccountsUser(req.user) || scope === "accounts") {
      return listAccountsVendorInvoices(req, res);
    }
    return listVerticalVendorInvoices(req, res);
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: err.message || "Failed to fetch vendor invoices",
    });
  }
}

async function repairAccountsInvoiceQueue(req, res) {
  try {
    if (!isAccountsUser(req.user) && !isVerticalAdminUser(req.user)) {
      return res.status(403).json({ success: false, message: "Not allowed" });
    }

    const result = await VendorInvoice.updateMany(
      {
        status: { $in: ["pending_vertical", "pending"] },
        verticalReviewedAt: { $exists: true, $ne: null },
        $or: [
          { projectCodeId: { $exists: true, $ne: null } },
          { projectName: { $exists: true, $ne: "" } },
        ],
      },
      { $set: { status: "forwarded" } },
      { runValidators: false }
    );

    return res.json({
      success: true,
      modified: result.modifiedCount,
      message:
        result.modifiedCount > 0
          ? `Fixed ${result.modifiedCount} invoice(s) for Accounts pending queue`
          : "No stuck invoices to fix",
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: err.message || "Repair failed",
    });
  }
}

async function resolveProjectForInvoice(body, invoice) {
  const fromBody = await resolveForwardProject(body || {});
  if (!fromBody.error) return fromBody;

  if (invoice?.projectCodeId) {
    const project = await ProjectCode.findById(invoice.projectCodeId).lean();
    if (project) {
      const fields = pickProjectFieldsFromCode(project);
      if (fields.projectName) {
        return {
          projectCodeId: project._id,
          projectName: fields.projectName,
          generatedCode: fields.generatedCode,
        };
      }
    }
  }

  const stored = getInvoiceProjectFields(invoice);
  if (stored.projectName) {
    return {
      projectCodeId: stored.projectCodeId || null,
      projectName: stored.projectName,
      generatedCode: stored.generatedCode,
    };
  }

  return fromBody;
}

async function resolveForwardProject(body) {
  const projectCodeId = String(body?.projectCodeId || "").trim();
  const projectNameInput = String(body?.projectName || "").trim();
  const generatedCodeInput = String(body?.generatedCode || "").trim();

  if (projectCodeId) {
    let project = await ProjectCode.findById(projectCodeId).lean();
    if (!project && generatedCodeInput) {
      project = await ProjectCode.findOne({ generatedCode: generatedCodeInput }).lean();
    }
    if (!project) {
      return { error: "Selected project was not found. Choose a project from List of Project Codes." };
    }
    const fields = pickProjectFieldsFromCode(project);
    if (!fields.projectName) {
      return { error: "Selected project has no project name" };
    }
    return {
      projectCodeId: project._id,
      projectName: fields.projectName,
      generatedCode: fields.generatedCode,
    };
  }

  if (!projectNameInput) {
    return {
      error:
        "Project name is required. Select a project from List of Project Codes before forwarding to Accounts.",
    };
  }

  const project = await ProjectCode.findOne({
    projectName: new RegExp(`^${projectNameInput.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i"),
  }).lean();

  if (!project) {
    return {
      error:
        "Project name must match an approved project from List of Project Codes.",
    };
  }

  const fields = pickProjectFieldsFromCode(project);
  return {
    projectCodeId: project._id,
    projectName: fields.projectName || projectNameInput,
    generatedCode: fields.generatedCode,
  };
}

async function assignVendorInvoiceProject(req, res) {
  try {
    if (!isVerticalAdminUser(req.user)) {
      return res.status(403).json({
        success: false,
        message: "Only vertical admin users can assign a project to an invoice",
      });
    }

    const invoice = await VendorInvoice.findById(req.params.id);
    if (!invoice) {
      return res.status(404).json({ success: false, message: "Invoice not found" });
    }

    const currentStatus = normalizeInvoiceStatus(invoice.status, invoice);
    if (
      !["pending_vertical", "returned_to_vertical", "pending", "forwarded"].includes(
        currentStatus
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Project cannot be assigned for this invoice status",
      });
    }

    const projectFields = await resolveProjectForInvoice(req.body || {}, invoice);
    if (projectFields.error) {
      return res.status(400).json({ success: false, message: projectFields.error });
    }

    const saved = await persistInvoiceProjectFields(invoice, projectFields);
    const [enriched] = await enrichVendorInvoices([saved]);
    return res.json({ success: true, invoice: enriched });
  } catch (err) {
    console.error("assignVendorInvoiceProject error:", err);
    return res.status(500).json({
      success: false,
      message: err.message || "Failed to assign project",
    });
  }
}

async function forwardVendorInvoiceToAccounts(req, res) {
  try {
    if (!isVerticalAdminUser(req.user)) {
      return res.status(403).json({
        success: false,
        message: "Only vertical admin users can forward invoices to Accounts",
      });
    }

    const invoice = await VendorInvoice.findById(req.params.id);
    if (!invoice) {
      return res.status(404).json({ success: false, message: "Invoice not found" });
    }

    const rawStatus = String(invoice.status || "").trim().toLowerCase();
    const currentStatus = normalizeInvoiceStatus(invoice.status, invoice);
    const accountsReturned = isAccountsReturnedToVertical(invoice);
    const vendorResubmittedPending =
      isVendorResubmittedPending(invoice) && ["pending_vertical", "pending"].includes(rawStatus);
    const reforwardAfterVendorResubmit =
      rawStatus === "forwarded" &&
      !!invoice.returnedToVendorByVertical &&
      !!invoice.vendorResubmittedAt;
    const canForward =
      ["pending_vertical", "returned_to_vertical", "pending"].includes(currentStatus) ||
      accountsReturned ||
      vendorResubmittedPending ||
      reforwardAfterVendorResubmit;
    const isProjectUpdateOnly =
      currentStatus === "forwarded" &&
      !accountsReturned &&
      !vendorResubmittedPending &&
      !reforwardAfterVendorResubmit;

    if (!canForward && !isProjectUpdateOnly) {
      return res.status(400).json({
        success: false,
        message: `Cannot forward invoice in status "${invoice.status}"`,
      });
    }

    const projectFields = await resolveProjectForInvoice(req.body || {}, invoice);
    if (projectFields.error) {
      return res.status(400).json({ success: false, message: projectFields.error });
    }

    const remarks = String(req.body?.remarks || "").trim();
    const reviewer = req.user.employeeName || req.user.email || "";
    const reviewedAt = new Date();

    const wasAccountsReturned = isAccountsReturnedToVertical(invoice);
    if (wasAccountsReturned && !isProjectUpdateOnly && !remarks) {
      return res.status(400).json({
        success: false,
        message: "Remarks are required when resending an invoice to Accounts",
      });
    }
    const extraSet = isProjectUpdateOnly
      ? {
          verticalForwardRemarks:
            remarks || invoice.verticalForwardRemarks || getVerticalForwardRemarks(invoice) || "",
        }
      : {
          status: "forwarded",
          verticalForwardRemarks: remarks,
          verticalReviewedBy: reviewer,
          verticalReviewedAt: reviewedAt,
          ...(wasAccountsReturned
            ? { remarks: "", reviewedBy: "" }
            : {}),
        };

    const saved = await persistInvoiceProjectFields(
      invoice,
      projectFields,
      extraSet,
      wasAccountsReturned && !isProjectUpdateOnly ? { reviewedAt: 1 } : {}
    );

    if (!saved || normalizeInvoiceStatus(saved.status, saved) !== "forwarded") {
      return res.status(500).json({
        success: false,
        message:
          "Forward did not update invoice status. Restart the backend (npm run dev) and try again.",
      });
    }

    const [enriched] = await enrichVendorInvoices([saved]);

    if (!enriched?.projectName) {
      return res.status(500).json({
        success: false,
        message:
          "Invoice was forwarded but project details did not save. Restart the backend (npm run dev) and forward again.",
      });
    }

    return res.json({
      success: true,
      invoice: enriched
        ? { ...enriched, displayStatus: verticalDisplayStatus(enriched) }
        : enriched,
    });
  } catch (err) {
    console.error("forwardVendorInvoiceToAccounts error:", err);
    return res.status(500).json({
      success: false,
      message: err.message || "Failed to forward invoice",
    });
  }
}

async function updateVerticalVendorInvoice(req, res) {
  try {
    if (!isVerticalAdminUser(req.user)) {
      return res.status(403).json({
        success: false,
        message: "Only vertical admin users can review vendor invoices",
      });
    }

    const { action, remarks } = req.body || {};
    const normalizedAction = String(action || "").trim().toLowerCase();

    if (!["forward", "return"].includes(normalizedAction)) {
      return res.status(400).json({
        success: false,
        message: "Action must be forward or return",
      });
    }

    if (normalizedAction === "return" && !String(remarks || "").trim()) {
      return res.status(400).json({
        success: false,
        message: "Remarks are required when returning an invoice to the vendor",
      });
    }

    const invoice = await VendorInvoice.findById(req.params.id);
    if (!invoice) {
      return res.status(404).json({ success: false, message: "Invoice not found" });
    }

    const currentStatus = normalizeInvoiceStatus(invoice.status, invoice);

    if (normalizedAction === "forward") {
      const canForward =
        ["pending_vertical", "returned_to_vertical", "pending"].includes(currentStatus) ||
        isAccountsReturnedToVertical(invoice);
      if (!canForward) {
        return res.status(400).json({
          success: false,
          message: "Only new or accounts-returned invoices can be forwarded to Accounts",
        });
      }
    } else if (
      !["pending_vertical", "returned_to_vertical"].includes(currentStatus) &&
      !isAccountsReturnedToVertical(invoice)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Only new submissions or invoices returned by Accounts can be sent back to the vendor",
      });
    }

    const reviewer = req.user.employeeName || req.user.email || "";
    invoice.verticalReviewedBy = reviewer;
    invoice.verticalReviewedAt = new Date();

    if (normalizedAction === "forward") {
      return forwardVendorInvoiceToAccounts(req, res);
    }

    invoice.status = "returned";
    invoice.verticalRemarks = String(remarks).trim();
    invoice.returnedToVendorByVertical = true;
    const projectSnapshot = getInvoiceProjectFields(invoice);
    if (projectSnapshot.projectName || projectSnapshot.projectCodeId) {
      invoice.assignedProjectName = projectSnapshot.projectName;
      invoice.assignedProjectCode = projectSnapshot.generatedCode;
      if (projectSnapshot.projectCodeId) {
        invoice.assignedProjectCodeId = projectSnapshot.projectCodeId;
      }
      if (!String(invoice.projectName || "").trim()) {
        invoice.projectName = projectSnapshot.projectName;
      }
      if (!String(invoice.generatedCode || invoice.projectCode || "").trim()) {
        invoice.generatedCode = projectSnapshot.generatedCode;
        invoice.projectCode = projectSnapshot.generatedCode;
      }
      if (!invoice.projectCodeId && projectSnapshot.projectCodeId) {
        invoice.projectCodeId = projectSnapshot.projectCodeId;
      }
    }
    await invoice.save();
    const [enriched] = await enrichVendorInvoices([invoice.toObject()]);
    return res.json({ success: true, invoice: enriched || invoice });
  } catch (err) {
    console.error("updateVerticalVendorInvoice error:", err);
    return res.status(500).json({
      success: false,
      message: err.message || "Failed to update invoice",
    });
  }
}

async function updateVendorInvoiceStatus(req, res) {
  try {
    const action = String(req.body?.action || "").trim().toLowerCase();
    if (["forward", "return"].includes(action)) {
      return updateVerticalVendorInvoice(req, res);
    }

    const statusHint = String(req.body?.status || "").trim().toLowerCase();
    if (statusHint === "forwarded") {
      req.body.action = "forward";
      return updateVerticalVendorInvoice(req, res);
    }

    if (statusHint === "approved" && isAccountsUser(req.user)) {
      return approveVendorInvoiceWithPayment(req, res);
    }

    if (isVerticalAdminUser(req.user)) {
      return updateVerticalVendorInvoice(req, res);
    }

    if (!isAccountsUser(req.user)) {
      return res.status(403).json({
        success: false,
        message: "Only accounts or vertical admin users can update invoice status",
      });
    }

    const { status, remarks } = req.body || {};
    let normalized = String(status || "").trim().toLowerCase();
    if (normalized === "rejected" || normalized === "returned") {
      normalized = "returned_to_vertical";
    }

    if (normalized === "approved") {
      return approveVendorInvoiceWithPayment(req, res);
    }

    if (!["returned_to_vertical"].includes(normalized)) {
      return res.status(400).json({
        success: false,
        message: "Status must be returned_to_vertical",
      });
    }

    if (normalized === "returned_to_vertical" && !String(remarks || "").trim()) {
      return res.status(400).json({
        success: false,
        message: "Remarks are required when returning an invoice to vertical admin",
      });
    }

    const invoice = await VendorInvoice.findById(req.params.id);
    if (!invoice) {
      return res.status(404).json({
        success: false,
        message: "Invoice not found",
      });
    }

    if (!invoiceCanBeReturnedToVertical(invoice)) {
      return res.status(400).json({
        success: false,
        message: "Only invoices forwarded by vertical admin can be returned",
      });
    }

    const reviewer = req.user.employeeName || req.user.email || "";
    const reviewedAt = new Date();
    const remarksText = String(remarks || "").trim();

    await VendorInvoice.findByIdAndUpdate(
      invoice._id,
      {
        $set: {
          status: "returned_to_vertical",
          remarks: remarksText,
          reviewedBy: reviewer,
          reviewedAt,
        },
      },
      { runValidators: false }
    );

    const updated = await VendorInvoice.findById(invoice._id).lean();
    const [enriched] = await enrichVendorInvoices([updated || invoice.toObject()]);
    return res.json({
      success: true,
      invoice: enriched
        ? { ...enriched, displayStatus: "returned_to_vertical" }
        : updated,
    });
  } catch (err) {
    console.error("updateVendorInvoiceStatus error:", err);
    return res.status(500).json({
      success: false,
      message: err.message || "Failed to update invoice status",
    });
  }
}

async function approveVendorInvoiceWithPayment(req, res) {
  try {
    if (!isAccountsUser(req.user)) {
      return res.status(403).json({
        success: false,
        message: "Only accounts users can approve vendor invoices with payment details",
      });
    }

    const invoice = await VendorInvoice.findById(req.params.id);
    if (!invoice) {
      return res.status(404).json({ success: false, message: "Invoice not found" });
    }

    if (!invoiceCanBeApproved(invoice)) {
      return res.status(400).json({
        success: false,
        message:
          "Only invoices forwarded by vertical admin can be approved. Ask vertical admin to forward with a project selected first.",
      });
    }

    const validated = validatePaymentApprovalPayload(req.body || {}, req.files);
    if (validated.error) {
      return res.status(400).json({ success: false, message: validated.error });
    }

    const reviewer = req.user.employeeName || req.user.email || "";
    const reviewedAt = new Date();
    const updated = await VendorInvoice.findByIdAndUpdate(
      invoice._id,
      {
        $set: {
          status: "approved",
          utrNumber: validated.utrNumber,
          paymentDate: validated.paymentDate,
          paymentAmount: validated.paymentAmount,
          incomeTaxDeducted: validated.incomeTaxDeducted,
          gstDeducted: validated.gstDeducted,
          paymentDocuments: validated.paymentDocuments,
          paymentApprovalRemarks: validated.paymentApprovalRemarks,
          accountsApprovalRemarks: validated.paymentApprovalRemarks,
          reviewedBy: reviewer,
          reviewedAt,
        },
      },
      { new: true, runValidators: false }
    ).lean();

    const [enriched] = await enrichVendorInvoices([updated || invoice.toObject()]);
    const saved = enriched || updated || invoice.toObject();
    return res.json({ success: true, invoice: saved });
  } catch (err) {
    console.error("approveVendorInvoiceWithPayment error:", err);
    return res.status(500).json({
      success: false,
      message: err.message || "Failed to approve invoice",
    });
  }
}

module.exports = {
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
};
