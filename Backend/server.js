const fs = require("fs");
const path = require("path");

// Load env
const backendEnvPath = path.resolve(__dirname, ".env");
const rootEnvPath = path.resolve(__dirname, "..", ".env");

if (fs.existsSync(backendEnvPath)) {
  require("dotenv").config({ path: backendEnvPath });
} else if (fs.existsSync(rootEnvPath)) {
  require("dotenv").config({ path: rootEnvPath });
} else {
  require("dotenv").config();
}

const {
  createApp,
  attachErrorHandlers,
  registerVendorInvoiceWorkflowRoutes,
} = require("./src/app");
const { connectDb } = require("./src/config/db");
const { protect } = require("./src/middleware/auth");
const {
  listReceivedVendorInvoices,
  repairAccountsInvoiceQueue,
} = require("./src/controllers/vendorInvoiceController");

async function start() {
  const port = process.env.PORT || 5000;

  try {
    await connectDb(process.env.MONGO_URI);
    console.log("MongoDB Connected");

    // Dynamic migration for legacy records (monthlyCTC = ctc)
    const OnboardingSubmission = require("./src/models/OnboardingSubmission");
    OnboardingSubmission.updateMany(
      { monthlyCTC: { $exists: false }, ctc: { $exists: true } },
      [ { $set: { monthlyCTC: "$ctc" } } ],
      { updatePipeline: true }
    ).then(res => {
      if (res.modifiedCount > 0) {
        console.log(`[Migration] Successfully migrated ${res.modifiedCount} legacy records to monthlyCTC`);
      } else {
        console.log("[Migration] No legacy records require migration.");
      }
    }).catch(err => {
      console.error("[Migration] Error migrating legacy records:", err.message);
    });
  } catch (err) {
    console.error("DB connection failed:", err.message);
  }

  const app = createApp({ skipErrorHandlers: true });

  registerVendorInvoiceWorkflowRoutes(app);
  app.get("/api/vendor-invoices/received", protect, listReceivedVendorInvoices);
  app.post("/api/vendor-invoices/repair-queue", protect, repairAccountsInvoiceQueue);

  app.get("/", (req, res) => {
    res.send("Saral Backend Running");
  });

  app.get("/api", (req, res) => {
    res.json({ success: true, message: "API running" });
  });

  attachErrorHandlers(app);

  app.listen(port, "0.0.0.0", () => {
    console.log(`Server running on port ${port}`);
    console.log(
      "[vendor-invoices] Approve: POST /api/vendor-invoices/approve-payment/:invoiceId (workflow v5)"
    );
  });
}

start();
