require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
const mongoose = require("mongoose");
const VendorInvoice = require("../src/models/VendorInvoice");

async function main() {
  const uri = process.env.MONGO_URI;
  if (!uri) {
    console.error("MONGO_URI not set");
    process.exit(1);
  }
  await mongoose.connect(uri);
  const invs = await VendorInvoice.find({
    verticalReviewedAt: { $exists: true, $ne: null },
  })
    .sort({ updatedAt: -1 })
    .limit(10)
    .lean();

  console.log("Recent vertically-reviewed invoices:");
  for (const i of invs) {
    console.log({
      id: String(i._id),
      status: i.status,
      projectName: i.projectName || "(empty)",
      generatedCode: i.generatedCode || "(empty)",
      projectCodeId: i.projectCodeId ? String(i.projectCodeId) : "(empty)",
      verticalRemarks: i.verticalRemarks || "(empty)",
    });
  }
  await mongoose.disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
