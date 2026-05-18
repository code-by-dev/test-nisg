const fs = require("fs");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
const mongoose = require("mongoose");
const Invoice = require("./src/models/Invoice");

async function check() {
  const uri = process.env.MONGO_URI || "mongodb://localhost:27017/saral";
  await mongoose.connect(uri);
  console.log("Connected to DB:", uri);
  const invoices = await Invoice.find().sort({ createdAt: -1 });
  console.log(`Found ${invoices.length} invoices`);
  invoices.forEach((inv, i) => {
    console.log(`\nInvoice ${i + 1}: Project ${inv.projectName}, Month ${inv.month}`);
    console.log("AnnexureData:", JSON.stringify(inv.annexureData, null, 2));
  });
  await mongoose.disconnect();
}

check();
