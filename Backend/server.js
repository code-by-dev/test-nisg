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

const { createApp } = require("./src/app");
const { connectDb } = require("./src/config/db");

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

  const app = createApp();
  app.set('trust proxy', 1); // trust first proxy (Nginx)

  // Health routes
  app.get("/", (req, res) => {
    res.send("Saral Backend Running");
  });

  app.get("/api", (req, res) => {
    res.json({ success: true, message: "API running" });
  });

  app.listen(port, "0.0.0.0", () => {
    console.log(`Server running on port ${port}`);
  });
}

start();
