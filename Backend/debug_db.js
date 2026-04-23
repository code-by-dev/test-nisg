const mongoose = require("mongoose");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const ProjectCode = require("./src/models/ProjectCode");
const ProjectCodeRequest = require("./src/models/ProjectCodeRequest");
const { connectDb } = require("./src/config/db");

async function debugData() {
  try {
    await connectDb(process.env.MONGO_URI);
    const codes = await ProjectCode.find().lean();
    const requests = await ProjectCodeRequest.find().lean();
    console.log("COLLECTION_DATA_START");
    console.log(JSON.stringify({ codes, requests }, null, 2));
    console.log("COLLECTION_DATA_END");
    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}

debugData();
