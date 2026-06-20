/**
 * revenueCalculator.js
 *
 * Handles automatic Revenue Booked updates on corresponding ProjectCode
 * documents whenever an invoice transitions to "Approved".
 *
 * Key design decisions:
 *   - Financial Year is read from invoice.financialYear first; falls back to
 *     computing it from invoice.month + invoice.year.
 *   - Pre-GST amount comes from invoice.subTotal.
 *   - De-duplication is enforced via ProjectCode.approvedInvoiceIds.
 *   - All writes happen within a provided Mongoose session (transaction).
 *   - Audit fields (updatedBy, updatedAt) are maintained.
 */

const Invoice = require("../models/Invoice");
const ProjectCode = require("../models/ProjectCode");

// ---------- helpers ----------

/**
 * Months that belong to the second half of a financial year
 * (January-March map to the FY that *started* the previous April).
 */
const JAN_MAR = new Set([
  "january", "february", "march",
  "jan", "feb", "mar",
  "1", "2", "3", "01", "02", "03",
]);

/**
 * Derive FY string from invoice fields.
 *
 * Priority:
 *   1. invoice.financialYear  (e.g. "2025-26 FY" or "2025-26")
 *   2. Computed from invoice.month + invoice.year
 *
 * Returns a normalised string like "2025-26 FY".
 */
function deriveFinancialYear(invoice) {
  // 1. Prefer explicit financialYear on the invoice
  if (invoice.financialYear && invoice.financialYear.trim()) {
    const fy = invoice.financialYear.trim();
    // Normalise: ensure it ends with " FY"
    return fy.endsWith("FY") ? fy : `${fy} FY`;
  }

  // 2. Fallback: compute from month + year
  const calendarYear = parseInt(invoice.year, 10);
  if (isNaN(calendarYear)) {
    throw new Error(
      `Cannot determine FY: invoice ${invoice._id} has no financialYear and year="${invoice.year}" is not a number.`
    );
  }

  const monthLower = (invoice.month || "").toLowerCase().trim();
  // If month is Jan-Mar, the FY started the previous April.
  const startYear = JAN_MAR.has(monthLower) ? calendarYear - 1 : calendarYear;
  const endYear = startYear + 1;
  const shortEnd = String(endYear).slice(-2); // "26"
  return `${startYear}-${shortEnd} FY`;
}

/**
 * updateProjectRevenue
 *
 * Core function called inside a transaction when an invoice is approved.
 *
 * @param {ObjectId|string} invoiceId  - The invoice being approved.
 * @param {string}          changer    - Display name / email of the approver.
 * @param {ClientSession}   session    - Mongoose session (transaction).
 */
async function updateProjectRevenue(invoiceId, changer, session) {
  // 1. Load the invoice
  const invoice = await Invoice.findById(invoiceId).session(session);
  if (!invoice) {
    throw new Error(`Revenue update aborted: Invoice ${invoiceId} not found.`);
  }

  // 2. Identify the project code on this invoice
  const projectCodeValue = invoice.projectId || invoice.projectCode;
  if (!projectCodeValue) {
    throw new Error(
      `Revenue update aborted: Invoice ${invoiceId} has no projectId / projectCode.`
    );
  }

  // 3. Find the matching ProjectCode document
  let project;
  if (mongoose.Types.ObjectId.isValid(projectCodeValue)) {
    project = await ProjectCode.findById(projectCodeValue).session(session);
  }
  if (!project) {
    project = await ProjectCode.findOne({
      generatedCode: projectCodeValue,
    }).session(session);
  }

  if (!project) {
    throw new Error(
      `Revenue update aborted: No ProjectCode found with id or generatedCode="${projectCodeValue}" for invoice ${invoiceId}.`
    );
  }

  // 4. De-duplication check
  const alreadyApproved =
    Array.isArray(project.approvedInvoiceIds) &&
    project.approvedInvoiceIds.some(
      (id) => id.toString() === invoiceId.toString()
    );

  if (alreadyApproved) {
    console.log(
      `[revenueCalculator] Invoice ${invoiceId} already in project ${project.generatedCode} approvedInvoiceIds – skipping.`
    );
    return; // idempotent – no error, no duplicate addition
  }

  // 5. Determine the pre-GST amount
  const preGstAmount = Number(invoice.subTotal);
  if (isNaN(preGstAmount) || preGstAmount <= 0) {
    throw new Error(
      `Revenue update aborted: Invoice ${invoiceId} has invalid subTotal="${invoice.subTotal}".`
    );
  }

  // 6. Determine financial year
  const fy = deriveFinancialYear(invoice);

  // 7. Update revenueBooked array
  //    Ensure the field is an array (handle legacy string/number values).
  if (!Array.isArray(project.revenueBooked)) {
    // Legacy: might be a bare number or string – wrap into array
    const legacyAmount = parseFloat(project.revenueBooked) || 0;
    project.revenueBooked = legacyAmount > 0
      ? [{ fy: "Legacy", amount: legacyAmount }]
      : [];
  }

  // Find or create the entry for this FY
  const fyEntry = project.revenueBooked.find((e) => e.fy === fy);
  if (fyEntry) {
    fyEntry.amount = (fyEntry.amount || 0) + preGstAmount;
  } else {
    project.revenueBooked.push({ fy, amount: preGstAmount });
  }

  // Sort revenueBooked array (Oldest -> Latest)
  project.revenueBooked.sort((a, b) => {
    const getYear = (fyStr) => {
      const match = (fyStr || "").match(/^(\d{4})/);
      return match ? parseInt(match[1], 10) : 0;
    };
    return getYear(a.fy) - getYear(b.fy);
  });

  // 8. Append invoice id for de-duplication tracking
  project.approvedInvoiceIds = project.approvedInvoiceIds || [];
  project.approvedInvoiceIds.push(invoice._id);

  // 9. Audit fields
  project.updatedBy = changer;
  project.updatedAt = new Date();

  // 10. Persist (within the same session / transaction)
  await project.save({ session });

  console.log(
    `[revenueCalculator] Project "${project.generatedCode}" FY="${fy}" revenueBooked updated (+${preGstAmount}). Approved by "${changer}".`
  );
}

module.exports = { updateProjectRevenue, deriveFinancialYear };
