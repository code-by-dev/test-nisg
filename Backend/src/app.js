const express = require("express");
const path = require("path");
const cors = require("cors");

const onboardingRoutes = require("./routes/onboardingRoutes");
const projectRoutes = require("./routes/projectRoutes");
const offerRoutes = require("./routes/offerRoutes");
const authRoutes = require("./routes/authRoutes");
const interviewRoutes = require("./routes/interviewRoutes");
const payrollRoutes = require("./routes/payrollRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");
const emailRoutes = require("./routes/emailRoutes");
const profileRoutes = require("./routes/profileRoutes");
const projectCodeRequestRoutes = require("./routes/projectCodeRequestRoutes");
const projectCodeRoutes = require("./routes/projectCodeRoutes");
const emailAccountRoutes = require("./routes/emailAccountRoutes");

function createApp() {
  const app = express();

  // ✅ CORS (important for frontend)
  app.use(cors({
    origin: ["https://saral.nisg.org"],
    credentials: true
  }));

  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ extended: true }));

  // ✅ Static uploads
  app.use("/uploads", express.static(path.join(__dirname, "..", "uploads")));

  // ✅ HEALTH CHECK ROUTES (VERY IMPORTANT)
  app.get("/", (_req, res) => {
    res.status(200).send("Backend working");
  });

  app.get("/api", (_req, res) => {
    res.status(200).json({
      success: true,
      message: "API is working"
    });
  });

  // =========================
  // 🔐 AUTH & PROFILE
  // =========================
  app.use("/api/auth", authRoutes);
  app.use("/api/profile", profileRoutes);

  // =========================
  // 📦 MAIN API ROUTES
  // =========================
  app.use("/api/onboarding", onboardingRoutes);
  app.use("/api/projects", projectRoutes);
  app.use("/api/offers", offerRoutes);
  app.use("/api/interviews", interviewRoutes);

  // Payroll & Email
  app.use("/api/payroll", payrollRoutes);
  app.use("/api/email", emailRoutes);

  // Email accounts (OAuth)
  app.use("/api/email-accounts", emailAccountRoutes);

  // Project codes
  app.use("/api/project-code-requests", projectCodeRequestRoutes);
  app.use("/api/project-codes", projectCodeRoutes);

  // Dashboard
  app.use("/api/dashboard", dashboardRoutes);

  // ❌ REMOVE THIS (IMPORTANT)
  // app.use("/", onboardingRoutes);

  // =========================
  // ❗ 404 HANDLER (CRITICAL)
  // =========================
  app.use((req, res) => {
    res.status(404).json({
      success: false,
      message: "Route not found"
    });
  });

  // =========================
  // ❗ ERROR HANDLER
  // =========================
  // ❗ 404 HANDLER (CRITICAL)
  // =========================
  app.use((req, res) => {
    res.status(404).json({
      success: false,
      message: "Route not found"
    });
  });

  // =========================
  // ❗ ERROR HANDLER
  // =========================
  app.use((err, _req, res, _next) => {
    console.error("Error:", err);

    res.status(500).json({
      success: false,
      message: err.message || "Internal server error"
    });
  });

  return app;
}

module.exports = { createApp };
