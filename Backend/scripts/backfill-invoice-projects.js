/**
 * Backfill projectName, projectCode, generatedCode on vendor invoices
 * that have projectCodeId but missing name/code.
 *
 * Usage: node Backend/scripts/backfill-invoice-projects.js
 */
require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
const mongoose = require("mongoose");
const VendorInvoice = require("../src/models/VendorInvoice");
const ProjectCode = require("../src/models/ProjectCode");

function pickFields(doc) {
  return {
    projectName: String(doc.projectName || doc["Project Name"] || "").trim(),
    generatedCode: String(
      doc.generatedCode || doc["Project Code"] || doc.projectCode || ""
    ).trim(),
  };
}

async function main() {
  const uri = process.env.MONGO_URI;
  if (!uri) {
    console.error("MONGO_URI not set in Backend/.env");
    process.exit(1);
  }
  await mongoose.connect(uri);

  const invoices = await VendorInvoice.find({
    $or: [
      { projectCodeId: { $exists: true, $ne: null } },
      { projectName: { $exists: true, $ne: "" } },
    ],
  }).lean();

  let updated = 0;
  for (const inv of invoices) {
    let name = String(inv.projectName || "").trim();
    let code = String(inv.generatedCode || inv.projectCode || "").trim();

    if (inv.projectCodeId && (!name || !code)) {
      const project = await ProjectCode.findById(inv.projectCodeId).lean();
      if (project) {
        const fields = pickFields(project);
        if (!name) name = fields.projectName;
        if (!code) code = fields.generatedCode;
      }
    }

    if (!name && !code) continue;

    await VendorInvoice.updateOne(
      { _id: inv._id },
      {
        $set: {
          projectName: name,
          generatedCode: code,
          projectCode: code,
        },
      }
    );
    updated += 1;
    console.log("Updated", String(inv._id), "->", name, code || "(no code)");
  }

  console.log("Done. Invoices updated:", updated, "of", invoices.length);
  await mongoose.disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
