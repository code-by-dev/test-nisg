const express = require("express");
const path = require("path");
const fs = require("fs");
const cors = require("cors");
const jobRoutes = require("./routes/jobRoutes");
const applicantRoutes = require("./routes/applicantRoutes");

// Routes
const onboardingRoutes = require("./routes/onboardingRoutes");
const projectRoutes = require("./routes/projectRoutes");
const offerRoutes = require("./routes/offerRoutes");
const authRoutes = require("./routes/authRoutes");
const interviewRoutes = require("./routes/interviewRoutes");
const payrollRoutes = require("./routes/payrollRoutes");
const attendanceRoutes = require("./routes/attendanceRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");
const emailRoutes = require("./routes/emailRoutes");
const profileRoutes = require("./routes/profileRoutes");
const projectCodeRequestRoutes = require("./routes/projectCodeRequestRoutes");
const projectCodeRoutes = require("./routes/projectCodeRoutes");
const emailAccountRoutes = require("./routes/emailAccountRoutes");
const noteRoutes = require("./routes/noteRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const invoiceRoutes = require("./routes/invoiceRoutes");
const invoiceDetailRoutes = require("./routes/invoiceDetailRoutes");
const bankDetailRoutes = require("./routes/bankDetailRoutes");
const fileRoutes = require("./routes/fileRoutes");
const bhrRoutes = require("./routes/bhrRoutes");
const ProjectCode = require("./models/ProjectCode");
const OnboardingSubmission = require("./models/OnboardingSubmission");

// Security middleware
const {
  helmetConfig,
  corsOptions,
  generalLimiter,
  authLimiter,
  uploadLimiter,
  downloadLimiter,
  validateRequest,
  sanitizeHeaders,
  securityLogger,
  securityErrorHandler
} = require("./middleware/security");


function createApp() {
  const app = express();

  // ===========================
  // 🛡️ SECURITY MIDDLEWARE (APPLIED EARLY)
  // ===========================
  
  // 1. Security headers
  app.use(helmetConfig);
  
  // 2. CORS
  app.use(cors(corsOptions));

  // 3. General rate limiting (applied globally, before auth check)
  app.use(generalLimiter);

  // 4. Request validation
  app.use(validateRequest);

  // 5. Sanitize headers
  app.use(sanitizeHeaders);

  // 6. Security logger
  app.use(securityLogger);

  // ===========================
  // 📁 FILES NOW STORED IN MONGODB (BSON Binary)
  // Upload directories kept only as fallback for old files on disk
  // ===========================

  // ✅ Body parsers (CRITICAL)
  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ extended: true }));

  // ✅ Static uploads with security headers
  const backendUploads = path.join(__dirname, "..", "uploads");
  const rootUploads = path.join(__dirname, "..", "..", "uploads");

  console.log(`[Static] Serving uploads from: ${backendUploads}`);
  console.log(`[Static] Serving root uploads from: ${rootUploads}`);

  // Serve static files with security headers
  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Security-Policy", "default-src 'none'; img-src 'self' data:; font-src 'self'");
    next();
  });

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
  app.use("/api/auth", authLimiter, authRoutes);

  // =========================
  // 📁 FILE UPLOAD ROUTES
  // =========================
  app.post("/api/files/upload", uploadLimiter);
  app.get("/api/files/download/:fileId", downloadLimiter);
  app.use("/api/files", fileRoutes);

  // =========================
  // 🏢 BHR ROUTES (Role-Protected)
  // =========================
  app.use("/api/bhr", bhrRoutes);

  // =========================
  // 📦 MAIN ROUTES
  // =========================
  app.use("/api/profile", profileRoutes);
  app.use("/api/onboarding", onboardingRoutes);
  app.use("/api/projects", projectRoutes);
  app.use("/api/offers", offerRoutes);
  app.use("/api/interviews", interviewRoutes);

  app.use("/api/payroll", payrollRoutes);
  app.use("/api/attendance", attendanceRoutes);
  app.use("/api/email", emailRoutes);
  app.use("/api/email-accounts", emailAccountRoutes);

  app.use("/api/project-code-requests", projectCodeRequestRoutes);
  app.use("/api/project-codes", projectCodeRoutes);

  app.use("/api/notes", noteRoutes);
  app.use("/api/notifications", notificationRoutes);

  app.use("/api/dashboard", dashboardRoutes);
  app.use("/api/jobs", jobRoutes);
  app.use("/api/applicant", applicantRoutes);
  app.use("/api/invoices", invoiceRoutes);
  app.use("/api/invoice-details", invoiceDetailRoutes);
  app.use("/api/bank-details", bankDetailRoutes);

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
        const workLocArr = splitField(project.designationWorkLocation || project["designationWorkLocation[]"]);
        const jobArr = splitField(project.jobResponsibilities || project["jobResponsibilities[]"]);

        projectDesignations = designationsArr;

        // Zip them together: each designation gets the edu/exp/workLoc/job at the same index
        designationsArr.forEach((d, i) => {
          requirementsByDesignation[d] = {
            educationQual: eduArr[i] || "",
            relevantExp:   expArr[i] || "",
            workLoc:       workLocArr[i] || "",
            jobResp:       jobArr[i] || ""
          };
        });
      }

      // Also pull designations from onboarding submissions for the same project code
      const records = await OnboardingSubmission.find(
        { projectCode: req.params.projectCode },
        { employeeDesignation: 1, educationQualRequired: 1, relevantExpRequired: 1, workLocation: 1 }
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
            workLoc:       r.workLocation           || existing.workLoc       || "",
            jobResp:       existing.jobResp || ""
          };
        }
      });

      const designationDetails = allDesignations.map(d => ({
        name: d,
        qualification: requirementsByDesignation[d]?.educationQual || "",
        experience: requirementsByDesignation[d]?.relevantExp || "",
        workLocation: requirementsByDesignation[d]?.workLoc || ""
      }));

      res.json({ 
        success: true, 
        designations: allDesignations, 
        requirementsByDesignation,
        designationDetails,
        hrSpoc: project ? (project.hrSpoc || "") : ""
      });
    } catch (err) {
      console.error("[designations]", err);
      res.status(500).json({ success: false, message: err.message });
    }
  });


  // =========================
  // ❗ SECURITY ERROR HANDLER
  // =========================
  app.use(securityErrorHandler);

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
