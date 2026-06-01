const VendorRegistration = require("../models/VendorRegistration");
const User = require("../models/User");
const jwt = require("jsonwebtoken");
const {
  buildPortalUsername,
  generatePortalPassword,
} = require("../utils/vendorCredentials");

const JWT_SECRET = process.env.JWT_SECRET || "your-secret-key-change-in-production";

function tryUserIdFromBearer(req) {
  try {
    const h = req.headers.authorization;
    if (!h || !h.startsWith("Bearer ")) return null;
    const token = h.split(" ")[1];
    if (!token || token === "null" || token === "undefined") return null;
    const decoded = jwt.verify(token, JWT_SECRET);
    return decoded.userId || null;
  } catch {
    return null;
  }
}

function canUpdateVendorAsRequester(vendor, reqUser, body) {
  if (!reqUser?._id) {
    return { ok: false, message: "Not authenticated" };
  }
  const requesterEmail = String(reqUser.email || "").trim().toLowerCase();
  const ownerEmail = String(vendor.submittedByEmail || "").trim().toLowerCase();
  const ownerUid = vendor.submittedByUserId;

  if (ownerUid && ownerUid.equals(reqUser._id)) {
    return { ok: true };
  }
  if (ownerEmail && requesterEmail && requesterEmail === ownerEmail) {
    return { ok: true };
  }
  const formEmail = String(body.submittedByEmail || "").trim().toLowerCase();
  if (!ownerUid && !ownerEmail && formEmail && requesterEmail && formEmail === requesterEmail) {
    return { ok: true };
  }

  return {
    ok: false,
    message:
      "You can only update your own vendor requests. " +
      `Logged in as: ${requesterEmail || "(no email on user)"}. ` +
      `Request owner on file: ${ownerEmail || "—"}. ` +
      "Log in with the same account you used to submit, or ask an admin to fix the record.",
  };
}

async function resolveUniquePortalUsername(vendor) {
  let username = buildPortalUsername(vendor);
  let attempt = 0;

  while (await User.findOne({ email: username })) {
    attempt += 1;
    username = `${buildPortalUsername(vendor)}${attempt}`;
  }

  return username;
}

function hasStoredCredentials(vendor) {
  return Boolean(
    String(vendor?.portalEmail || "").trim() &&
      String(vendor?.portalPassword || "").trim()
  );
}

function buildCredentialsPayload(portalResult) {
  return {
    portalEmail: String(portalResult.portalEmail || "").trim(),
    portalPassword: String(portalResult.portalPassword || "").trim(),
    created: Boolean(portalResult.created),
    regenerated: Boolean(portalResult.regenerated),
  };
}

async function persistVendorCredentials(vendor, portalResult) {
  const portalEmail = String(portalResult.portalEmail || "").trim();
  const portalPassword = String(portalResult.portalPassword || "").trim();
  const portalUserId = portalResult.vendor?.portalUserId || vendor.portalUserId;

  if (!portalEmail || !portalPassword) {
    throw new Error("Generated credentials are incomplete");
  }

  const updateFields = {
    portalEmail,
    portalPassword,
    portalUserId,
  };
  if (vendor.status) {
    updateFields.status = vendor.status;
  }
  if (vendor.remarks !== undefined) {
    updateFields.remarks = vendor.remarks;
  }
  if (vendor.reviewedBy !== undefined) {
    updateFields.reviewedBy = vendor.reviewedBy;
  }

  const updated = await VendorRegistration.findByIdAndUpdate(
    vendor._id,
    { $set: updateFields },
    { new: true, runValidators: true }
  );

  if (!updated) {
    throw new Error("Vendor record not found while saving credentials");
  }

  return updated;
}

async function ensureVendorPortalUser(vendor) {
  const displayName =
    String(vendor.firmServiceProvider || "").trim() ||
    String(vendor.ownerName || "").trim() ||
    "Vendor User";

  if (vendor.portalUserId) {
    const existingUser = await User.findById(vendor.portalUserId);
    if (existingUser) {
      if (hasStoredCredentials(vendor)) {
        return {
          vendor,
          portalEmail: vendor.portalEmail,
          portalPassword: vendor.portalPassword,
          created: false,
        };
      }

      const portalPassword = generatePortalPassword(10);
      const portalEmail =
        String(vendor.portalEmail || "").trim() || existingUser.email;

      existingUser.password = portalPassword;
      existingUser.employeeName = displayName;
      existingUser.employeeType = "Vendor";
      existingUser.roles = ["Vendor"];
      existingUser.vendorRegistrationId = vendor._id;
      existingUser.isActive = true;
      await existingUser.save();

      vendor.portalEmail = portalEmail;
      vendor.portalPassword = portalPassword;

      return {
        vendor,
        portalEmail,
        portalPassword,
        created: false,
        regenerated: true,
      };
    }
  }

  const portalUsername = await resolveUniquePortalUsername(vendor);
  const portalPassword = generatePortalPassword(10);

  const newUser = new User({
    email: portalUsername,
    password: portalPassword,
    employeeName: displayName,
    employeeType: "Vendor",
    roles: ["Vendor"],
    vendorRegistrationId: vendor._id,
    isActive: true,
  });

  try {
    await newUser.save();
  } catch (err) {
    throw new Error(`Could not create vendor login user: ${err.message}`);
  }

  vendor.portalEmail = portalUsername;
  vendor.portalPassword = portalPassword;
  vendor.portalUserId = newUser._id;

  return {
    vendor,
    portalEmail: portalUsername,
    portalPassword,
    created: true,
  };
}

async function generateVendorCredentials(req, res) {
  req.body = { ...(req.body || {}), generateCredentials: true };
  return updateVendorStatus(req, res);
}

function asTrimmedString(value) {
  return String(value || "").trim();
}

function getFilePath(files, key) {
  return files?.[key]?.[0]?.filename
    ? `uploads/vendor_documents/${files[key][0].filename}`
    : "";
}

function parseServicesProvided(body) {
  return asTrimmedString(body.servicesProvided)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function normalizeVendorEmail(value) {
  return String(value || "").trim().toLowerCase();
}

function isValidVendorEmail(value) {
  const email = normalizeVendorEmail(value);
  if (!email) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function resolveVendorEmail(body, existing = null) {
  if (body && body.email !== undefined && body.email !== null) {
    return normalizeVendorEmail(body.email);
  }
  return normalizeVendorEmail(existing?.email || "");
}

function validateVendorRegistrationBody(body, existing = null) {
  if (!asTrimmedString(body.firmServiceProvider)) {
    return "Name of Firm/Service Provider is required";
  }
  if (!isValidVendorEmail(resolveVendorEmail(body, existing))) {
    return "A valid vendor email ID is required";
  }
  if (!asTrimmedString(body.paymentMode)) {
    return "Payment mode is required";
  }
  const servicesProvided = parseServicesProvided(body);
  if (!servicesProvided.length) {
    return "At least one service provided to NISG is required";
  }
  return null;
}

function applySubmitterFromRequest(fields, req, body = {}) {
  const fromUser = req.user || {};
  const name = String(
    fromUser.employeeName || fromUser.name || body.submittedBy || ""
  ).trim();
  const email = normalizeVendorEmail(
    fromUser.email || body.submittedByEmail || ""
  );
  if (name) fields.submittedBy = name;
  if (email) fields.submittedByEmail = email;
  return fields;
}

function resolveAccountsReviewerName(req, body = {}) {
  const fromUser = String(
    req.user?.employeeName || req.user?.name || req.user?.email || ""
  ).trim();
  if (fromUser) return fromUser;

  const fromBody = String(body.reviewedBy || "").trim();
  if (fromBody) return fromBody;

  return "";
}

function pickSubmissionRemarks(body, existing = null) {
  if (body.remarks !== undefined && body.remarks !== null) {
    return asTrimmedString(body.remarks);
  }
  if (existing) {
    return asTrimmedString(existing.submissionRemarks || existing.remarks);
  }
  return "";
}

function buildVendorFields(body, files, existing = null) {
  const servicesProvided = parseServicesProvided(body);
  const pickFile = (key, existingPath) =>
    getFilePath(files, key) || (existing ? existing[existingPath] || "" : "");
  const submissionRemarks = pickSubmissionRemarks(body, existing);

  return {
    firmServiceProvider: asTrimmedString(body.firmServiceProvider),
    ownerName: asTrimmedString(body.ownerName),
    detailsServiceProvider: asTrimmedString(body.detailsServiceProvider),
    pan: asTrimmedString(body.pan),
    tan: asTrimmedString(body.tan),
    gst: asTrimmedString(body.gst),
    address: asTrimmedString(body.address),
    registrationNumber: asTrimmedString(body.registrationNumber),
    email: resolveVendorEmail(body, existing),
    mobileNumber: asTrimmedString(body.mobileNumber),
    alternateMobileNumber: asTrimmedString(body.alternateMobileNumber),
    servicesProvided,
    copyOfWorkOrder: asTrimmedString(body.copyOfWorkOrder),
    dateOfStartService: asTrimmedString(body.dateOfStartService),
    dateOfCompletionService: asTrimmedString(body.dateOfCompletionService),
    paymentMode: asTrimmedString(body.paymentMode),
    placeOfSupplyCity: asTrimmedString(body.placeOfSupplyCity),
    placeOfSupplyState: asTrimmedString(body.placeOfSupplyState),
    bankAccountNumber: asTrimmedString(body.bankAccountNumber),
    ifscCode: asTrimmedString(body.ifscCode),
    submittedBy: asTrimmedString(body.submittedBy),
    submittedByEmail: asTrimmedString(body.submittedByEmail),
    panFilePath: pickFile("panFile", "panFilePath"),
    tanFilePath: pickFile("tanFile", "tanFilePath"),
    gstFilePath: pickFile("gstFile", "gstFilePath"),
    addressFilePath: pickFile("addressFile", "addressFilePath"),
    registrationFilePath: pickFile("registrationFile", "registrationFilePath"),
    cancelledChequeFilePath: pickFile("cancelledChequeFile", "cancelledChequeFilePath"),
    workOrderFilePath: pickFile("workOrderFile", "workOrderFilePath"),
    additionalDocumentFilePath: pickFile(
      "additionalDocumentFile",
      "additionalDocumentFilePath"
    ),
    submissionRemarks,
    remarks: existing ? existing.remarks || "" : submissionRemarks,
  };
}

async function createVendorRegistration(req, res) {
  try {
    const body = req.body || {};
    const files = req.files || {};

    const validationError = validateVendorRegistrationBody(body);
    if (validationError) {
      return res.status(400).json({ success: false, message: validationError });
    }

    const fields = buildVendorFields(body, files);
    applySubmitterFromRequest(fields, req, body);
    const submitterId = tryUserIdFromBearer(req);
    if (submitterId) {
      fields.submittedByUserId = submitterId;
    } else if (req.user?._id) {
      fields.submittedByUserId = req.user._id;
    }

    const record = await VendorRegistration.create(fields);

    return res.status(201).json({ success: true, vendor: record });
  } catch (err) {
    console.error("Vendor registration create error:", err);
    return res.status(500).json({
      success: false,
      message: err.message || "Failed to create vendor registration",
    });
  }
}

async function listVendorRegistrations(req, res) {
  try {
    const filter = {};
    if (req.query.status) filter.status = req.query.status;

    const records = await VendorRegistration.find(filter).sort({ createdAt: -1 });
    return res.json({ success: true, vendors: records });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: err.message || "Failed to fetch vendor registrations",
    });
  }
}

async function getVendorRegistrationById(req, res) {
  try {
    const record = await VendorRegistration.findById(req.params.id);
    if (!record) {
      return res
        .status(404)
        .json({ success: false, message: "Vendor registration not found" });
    }

    // Backfill for older records created before `submissionRemarks` existed.
    // Only do it when the request is still pending, so we don't accidentally
    // treat review remarks (for rejected/approved) as submission remarks.
    if (
      (!record.submissionRemarks || String(record.submissionRemarks).trim() === "") &&
      record.status === "pending" &&
      record.remarks &&
      String(record.remarks).trim() !== ""
    ) {
      record.submissionRemarks = String(record.remarks).trim();
      await record.save();
    }

    return res.json({ success: true, vendor: record });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: err.message || "Failed to fetch vendor registration",
    });
  }
}

async function updateVendorRegistration(req, res) {
  try {
    const body = req.body || {};
    const files = req.files || {};

    const vendor = await VendorRegistration.findById(req.params.id);
    if (!vendor) {
      return res.status(404).json({
        success: false,
        message: "Vendor registration not found",
      });
    }

    if (vendor.status !== "pending") {
      return res.status(400).json({
        success: false,
        message: "Only pending vendor requests can be updated",
      });
    }

    const perm = canUpdateVendorAsRequester(vendor, req.user, body);
    if (!perm.ok) {
      return res.status(403).json({ success: false, message: perm.message });
    }

    const validationError = validateVendorRegistrationBody(body, vendor);
    if (validationError) {
      return res.status(400).json({ success: false, message: validationError });
    }

    const fields = buildVendorFields(body, files, vendor);
    fields.submittedBy = vendor.submittedBy;
    fields.submittedByEmail = vendor.submittedByEmail;
    Object.assign(vendor, fields);
    vendor.status = "pending";
    if (!vendor.submittedByUserId && req.user?._id) {
      vendor.submittedByUserId = req.user._id;
    }
    await vendor.save();

    return res.json({ success: true, vendor });
  } catch (err) {
    console.error("Vendor registration update error:", err);
    return res.status(500).json({
      success: false,
      message: err.message || "Failed to update vendor registration",
    });
  }
}

async function updateVendorStatus(req, res) {
  try {
    const body = req.body || {};
    const generateOnly = body.generateCredentials === true;
    const status = body.status;
    const remarks =
      body.remarks !== undefined && body.remarks !== null
        ? String(body.remarks).trim()
        : undefined;
    const allowed = ["pending", "approved", "rejected"];

    let vendor = await VendorRegistration.findById(req.params.id);

    if (!vendor) {
      return res.status(404).json({
        success: false,
        message: "Vendor not found",
      });
    }

    // For legacy records, preserve VA submission remarks if stored in `remarks`.
    if (
      (!vendor.submissionRemarks || String(vendor.submissionRemarks).trim() === "") &&
      vendor.status === "pending" &&
      vendor.remarks &&
      String(vendor.remarks).trim() !== ""
    ) {
      vendor.submissionRemarks = String(vendor.remarks).trim();
      await vendor.save();
    }

    if (generateOnly || body.generateCredentials === "true") {
      if (vendor.status !== "approved") {
        return res.status(400).json({
          success: false,
          message: "Vendor must be approved before generating login credentials",
        });
      }

      const portalResult = await ensureVendorPortalUser(vendor);
      const portalCredentials = buildCredentialsPayload(portalResult);
      const updatedVendor = await persistVendorCredentials(vendor, portalResult);

      return res.json({
        success: true,
        apiVersion: 2,
        vendor: updatedVendor,
        portalCredentials,
      });
    }

    if (!status || !allowed.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Invalid status. Must be one of: ${allowed.join(", ")}`,
      });
    }

    vendor.status = status;
    if (status === "approved" || status === "rejected") {
      const reviewerName = resolveAccountsReviewerName(req, body);
      if (reviewerName) {
        vendor.reviewedBy = reviewerName;
      }
    }
    if (remarks !== undefined && remarks.length > 0) {
      vendor.remarks = remarks;
    } else if (status === "rejected") {
      vendor.remarks = remarks || "";
    }

    let portalCredentials = null;

    if (status === "approved") {
      const portalResult = await ensureVendorPortalUser(vendor);
      portalCredentials = buildCredentialsPayload(portalResult);
      vendor = await persistVendorCredentials(vendor, portalResult);
    } else {
      await vendor.save();
    }

    return res.json({
      success: true,
      apiVersion: 2,
      vendor,
      portalCredentials,
    });
  } catch (err) {
    console.error("updateVendorStatus error:", err);
    return res.status(500).json({
      success: false,
      message: err.message || "Error updating status",
    });
  }
}

async function getMyVendorProfile(req, res) {
  try {
    const isVendor =
      req.user?.employeeType === "Vendor" ||
      (Array.isArray(req.user?.roles) && req.user.roles.includes("Vendor"));

    if (!isVendor) {
      return res.status(403).json({
        success: false,
        message: "Only vendor users can access this profile",
      });
    }

    const vendor = await VendorRegistration.findById(req.user.vendorRegistrationId);
    if (!vendor) {
      return res.status(404).json({
        success: false,
        message: "Vendor registration not found for this account",
      });
    }

    const safeVendor = vendor.toObject();
    delete safeVendor.portalPassword;

    return res.json({ success: true, vendor: safeVendor });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: err.message || "Failed to fetch vendor profile",
    });
  }
}

async function updateMyVendorProfile(req, res) {
  try {
    const isVendor =
      req.user?.employeeType === "Vendor" ||
      (Array.isArray(req.user?.roles) && req.user.roles.includes("Vendor"));

    if (!isVendor) {
      return res.status(403).json({
        success: false,
        message: "Only vendor users can update this profile",
      });
    }

    if (!req.user.vendorRegistrationId) {
      return res.status(404).json({
        success: false,
        message: "Vendor registration not linked to this account",
      });
    }

    const vendor = await VendorRegistration.findById(req.user.vendorRegistrationId);
    if (!vendor) {
      return res.status(404).json({
        success: false,
        message: "Vendor registration not found for this account",
      });
    }

    const body = req.body || {};
    const files = req.files || {};

    const validationError = validateVendorRegistrationBody(body, vendor);
    if (validationError) {
      return res.status(400).json({ success: false, message: validationError });
    }

    const fields = buildVendorFields(body, files, vendor);

    fields.pan = vendor.pan;
    fields.tan = vendor.tan;
    fields.gst = vendor.gst;
    fields.detailsServiceProvider = vendor.detailsServiceProvider;
    fields.panFilePath = vendor.panFilePath;
    fields.tanFilePath = vendor.tanFilePath;
    fields.gstFilePath = vendor.gstFilePath;
    fields.submittedBy = vendor.submittedBy;
    fields.submittedByEmail = vendor.submittedByEmail;
    fields.status = vendor.status;
    fields.submissionRemarks = vendor.submissionRemarks || vendor.remarks || "";
    fields.remarks = vendor.remarks;
    fields.portalEmail = vendor.portalEmail;
    fields.portalPassword = vendor.portalPassword;
    fields.portalUserId = vendor.portalUserId;

    Object.assign(vendor, fields);
    await vendor.save();

    const safeVendor = vendor.toObject();
    delete safeVendor.portalPassword;

    return res.json({ success: true, vendor: safeVendor });
  } catch (err) {
    console.error("Vendor profile update error:", err);
    return res.status(500).json({
      success: false,
      message: err.message || "Failed to update vendor profile",
    });
  }
}

module.exports = {
  createVendorRegistration,
  listVendorRegistrations,
  getVendorRegistrationById,
  updateVendorRegistration,
  updateVendorStatus,
  generateVendorCredentials,
  getMyVendorProfile,
  updateMyVendorProfile,
};
