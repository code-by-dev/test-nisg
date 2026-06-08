const mongoose = require("mongoose");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const Invoice = require("./src/models/Invoice");
const { connectDb } = require("./src/config/db");

async function checkInvoices() {
  try {
    const mongoUri = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/nisg-hr";
    console.log("Connecting to:", mongoUri);
    await connectDb(mongoUri);
    const invoices = await Invoice.find().sort({ createdAt: -1 }).limit(5).lean();
    console.log("INVOICES_START");
    console.log(JSON.stringify(invoices.map(inv => ({
      id: inv._id,
      projectName: inv.projectName,
      month: inv.month,
      invoiceNo: inv.invoiceNo,
      annexureDataLength: inv.annexureData ? inv.annexureData.length : null,
      annexureData: inv.annexureData
    })), null, 2));
    console.log("INVOICES_END");
    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}

checkInvoices();
