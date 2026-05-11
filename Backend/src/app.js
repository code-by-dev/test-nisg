const express = require("express");
const path = require("path");
const fs = require("fs");
const cors = require("cors");

// Routes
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
const noteRoutes = require("./routes/noteRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
<<<<<<< HEAD
const invoiceRoutes = require("./routes/invoiceRoutes");
const ProjectCode = require("./models/ProjectCode");
const OnboardingSubmission = require("./models/OnboardingSubmission");

=======
>>>>>>> d3e205c082630f40a02a6ceb030eaa8825dd2e93


function createApp() {
  const app = express();

  // Ensure uploads directories exist
  const uploadsDir = path.join(__dirname, "..", "uploads");
  const workOrdersDir = path.join(uploadsDir, "work_orders");
  const profileDir = path.join(uploadsDir, "profile");
  const resumesDir = path.join(uploadsDir, "resumes");
  const invoicesDir = path.join(uploadsDir, "invoices");
  [uploadsDir, workOrdersDir, profileDir, resumesDir, invoicesDir].forEach(d => {
    if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
  });

  app.use(cors({
   origin: [
  "http://127.0.0.1:5500",
  "http://localhost:5500",
  "http://127.0.0.1:5501",
  "http://localhost:5501",
  "http://43.231.249.169:9461",
  "https://saral.nisg.org",
  "http://saral.nisg.org"
],
    credentials: true

  }));

  // ✅ Body parsers (CRITICAL)
  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ extended: true }));

  // ✅ Static uploads
  const backendUploads = path.join(__dirname, "..", "uploads");
  const rootUploads = path.join(__dirname, "..", "..", "uploads");

  console.log(`[Static] Serving uploads from: ${backendUploads}`);
  console.log(`[Static] Serving root uploads from: ${rootUploads}`);

  app.use("/uploads", express.static(backendUploads));
  app.use("/api/uploads", express.static(backendUploads));
  app.use("/uploads", express.static(rootUploads));
  app.use("/api/uploads", express.static(rootUploads));

  // =========================
  // ✅ HEALTH CHECK
  // =========================
  app.get("/", (_req, res) => {
    res.send("Backend working");
  });

  app.get("/api", (_req, res) => {
    res.json({
      success: true,
      message: "API is working"
    });
  });

  // =========================
  // 🔐 AUTH ROUTES
  // =========================
  app.use("/api/auth", authRoutes);

  // =========================
  // 📦 MAIN ROUTES
  // =========================
  app.use("/api/profile", profileRoutes);
  app.use("/api/onboarding", onboardingRoutes);
  app.use("/api/projects", projectRoutes);
  app.use("/api/offers", offerRoutes);
  app.use("/api/interviews", interviewRoutes);

  app.use("/api/payroll", payrollRoutes);
  app.use("/api/email", emailRoutes);
  app.use("/api/email-accounts", emailAccountRoutes);

  app.use("/api/project-code-requests", projectCodeRequestRoutes);
  app.use("/api/project-codes", projectCodeRoutes);

  app.use("/api/notes", noteRoutes);
  app.use("/api/notifications", notificationRoutes);

  app.use("/api/dashboard", dashboardRoutes);
<<<<<<< HEAD
  app.use("/api/jobs", jobRoutes);
  app.use("/api/invoices", invoiceRoutes);

  // ── GET /api/designations/:projectCode ──
  app.get("/api/designations/:projectCode", async (req, res) => {
    try {
      const Project = require("./models/Project");
      // Try finding by projectCode first, then fall back to project name
      let project = await Project.findOne({ projectCode: req.params.projectCode }).lean();
      
      // If not found by code, try searching by project name (passed as query param)
      if (!project && req.query.name) {
        project = await Project.findOne({ 
          projectName: new RegExp("^" + req.query.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$", "i") 
        }).lean();
      }
      
      // If still not found by exact name, try partial match
      if (!project && req.query.name) {
        project = await Project.findOne({ 
          projectName: new RegExp(req.query.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i") 
        }).lean();
      }

      const requirementsByDesignation = {};
      let projectDesignations = [];

      if (project) {
        // Split all three parallel |||‑delimited fields
        const splitField = (val) => {
          if (Array.isArray(val)) return val.map(s => String(s || "").trim());
          return (typeof val === "string" ? val : "")
            .split("|||")
            .map(s => s.trim());
        };

        const designationsArr = splitField(project.designation || project["designation[]"]).filter(Boolean);
        const eduArr = splitField(project.educationalQualificationRequired || project["educationalQualificationRequired[]"]);
        const expArr = splitField(project.relevantExperienceRequired || project["relevantExperienceRequired[]"]);
        const jobArr = splitField(project.jobResponsibilities || project["jobResponsibilities[]"]);

        projectDesignations = designationsArr;

        // Zip them together: each designation gets the edu/exp/job at the same index
        designationsArr.forEach((d, i) => {
          requirementsByDesignation[d] = {
            educationQual: eduArr[i] || "",
            relevantExp:   expArr[i] || "",
            jobResp:       jobArr[i] || ""
          };
        });
      }

      // Also pull designations from onboarding submissions for the same project code
      const records = await OnboardingSubmission.find(
        { projectCode: req.params.projectCode },
        { employeeDesignation: 1, educationQualRequired: 1, relevantExpRequired: 1 }
      ).lean();

      const allDesignations = [...new Set([
        ...projectDesignations,
        ...records
          .map(r => r.employeeDesignation)
          .filter(d => d && String(d).trim())
      ])];

      // Overwrite with specific onboarding submission requirements if they exist
      records.forEach(r => {
        if (r.employeeDesignation && (r.educationQualRequired || r.relevantExpRequired)) {
          const existing = requirementsByDesignation[r.employeeDesignation] || {};
          requirementsByDesignation[r.employeeDesignation] = {
            educationQual: r.educationQualRequired || existing.educationQual || "",
            relevantExp:   r.relevantExpRequired   || existing.relevantExp   || "",
            jobResp:       existing.jobResp || ""
          };
        }
      });

      res.json({ success: true, designations: allDesignations, requirementsByDesignation });
    } catch (err) {
      console.error("[designations]", err);
      res.status(500).json({ success: false, message: err.message });
    }
  });



=======
>>>>>>> d3e205c082630f40a02a6ceb030eaa8825dd2e93


  // =========================
  // ❗ 404 HANDLER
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
