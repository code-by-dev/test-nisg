const mongoose = require("mongoose");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });

const { connectDb } = require("./src/config/db");
const ProjectCodeRequest = require("./src/models/ProjectCodeRequest");
const ProjectCode = require("./src/models/ProjectCode");

async function migrate() {
  try {
    await connectDb(process.env.MONGO_URI);
    console.log("Connected to DB...");

    const approvedRequests = await ProjectCodeRequest.find({ status: "approved" }).lean();
    console.log(`Found ${approvedRequests.length} approved requests to migrate.`);

    for (const req of approvedRequests) {
      if (!req.generatedCode) continue;

      const existing = await ProjectCode.findOne({ generatedCode: req.generatedCode });
      if (!existing) {
        await ProjectCode.create({
          ministryState: req.ministryState,
          client: req.client,
          projectName: req.projectName,
          projectShortForm: req.projectShortForm,
          baseLocation: req.baseLocation,
          country: req.country,
          billingState: req.billingState,
          startYear: req.startYear,
          buCode: req.buCode,
          accountManager: req.accountManager,
          reportingManager: req.reportingManager,
          generatedCode: req.generatedCode,
          submittedBy: req.submittedBy,
          submittedByEmail: req.submittedByEmail,
          createdAt: req.createdAt,
          updatedAt: req.updatedAt
        });
        console.log(`Migrated code: ${req.generatedCode}`);
      }

      await ProjectCodeRequest.findByIdAndDelete(req._id);
      console.log(`Deleted transferred request: ${req._id}`);
    }

    console.log("Migration complete!");
    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}

migrate();
