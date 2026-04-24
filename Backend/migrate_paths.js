const mongoose = require("mongoose");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const ProjectCode = require("./src/models/ProjectCode");
const ProjectCodeRequest = require("./src/models/ProjectCodeRequest");
const { connectDb } = require("./src/config/db");

async function migrate() {
  try {
    await connectDb(process.env.MONGO_URI);
    console.log("Connected to DB...");

    const fixPath = (p) => {
      if (!p) return p;
      // Remove leading slash if present
      let clean = p.startsWith("/") ? p.substring(1) : p;
      
      // If it starts with uploads/ but not uploads/work_orders/
      if (clean.startsWith("uploads/") && !clean.startsWith("uploads/work_orders/")) {
        return clean.replace("uploads/", "uploads/work_orders/");
      }
      return clean;
    };

    const codes = await ProjectCode.find({});
    console.log(`Found ${codes.length} project codes.`);
    for (const doc of codes) {
      const oldPath = doc.workOrderPath || doc.workOrderUrl || doc.workOrder;
      const newPath = fixPath(oldPath);
      if (newPath !== oldPath) {
        doc.workOrderPath = newPath;
        doc.workOrderUrl = "/" + newPath; // Keep workOrderUrl for legacy if needed
        await doc.save();
        console.log(`Updated Code ${doc.generatedCode}: ${oldPath} -> ${newPath}`);
      }
    }

    const requests = await ProjectCodeRequest.find({});
    console.log(`Found ${requests.length} requests.`);
    for (const doc of requests) {
      const oldPath = doc.workOrderPath;
      const newPath = fixPath(oldPath);
      if (newPath !== oldPath) {
        doc.workOrderPath = newPath;
        await doc.save();
        console.log(`Updated Request ${doc._id}: ${oldPath} -> ${newPath}`);
      }
    }

    console.log("Migration complete.");
    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}

migrate();
