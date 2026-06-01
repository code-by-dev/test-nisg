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
  const all = await VendorInvoice.find({}).sort({ updatedAt: -1 }).lean();
  console.log("Total invoices:", all.length);
  for (const i of all) {
    const firm = String(i.firmServiceProvider || "").toLowerCase();
    if (
      firm.includes("test28") ||
      i.status === "forwarded" ||
      i.verticalReviewedAt
    ) {
      console.log({
        firm: i.firmServiceProvider,
        status: i.status,
        verticalReviewedAt: i.verticalReviewedAt,
        verticalReviewedBy: i.verticalReviewedBy,
        id: String(i._id),
      });
    }
  }
  const forwarded = await VendorInvoice.countDocuments({ status: "forwarded" });
  const pendingVertical = await VendorInvoice.countDocuments({ status: "pending_vertical" });
  const withReview = await VendorInvoice.countDocuments({
    verticalReviewedAt: { $exists: true, $ne: null },
  });
  console.log("Counts:", { forwarded, pending_vertical: pendingVertical, withVerticalReview: withReview });
  await mongoose.disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
