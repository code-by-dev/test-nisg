const express = require("express");
const path = require("path");
const fs = require("fs");
const cors = require("cors");
const jobRoutes = require("./routes/jobRoutes");
<<<<<<< HEAD
=======

>>>>>>> 44928e6f2fd840b50695d2de5a07991efeb5c750
// Routes
const onboardingRoutes = require("./routes/onboardingRoutes");
const projectRoutes = require("./routes/projectRoutes");
const offerRoutes = require("./routes/offerRoutes");
const authRoutes = require("./routes/authRoutes");
const interviewRoutes = require("./routes/interviewRoutes");
const payrollRoutes = require("./routes/payrollRoutes");
<<<<<<< HEAD
=======
const attendanceRoutes = require("./routes/attendanceRoutes");
>>>>>>> 44928e6f2fd840b50695d2de5a07991efeb5c750
const dashboardRoutes = require("./routes/dashboardRoutes");
const emailRoutes = require("./routes/emailRoutes");
const profileRoutes = require("./routes/profileRoutes");
const projectCodeRequestRoutes = require("./routes/projectCodeRequestRoutes");
const projectCodeRoutes = require("./routes/projectCodeRoutes");
<<<<<<< HEAD
const vendorRegistrationRoutes = require("./routes/vendorRegistrationRoutes");
const { protect } = require("./middleware/auth");
const handleVendorUpdate = vendorRegistrationRoutes.handleVendorUpdate;
const handleMyProfileUpdate = vendorRegistrationRoutes.handleMyProfileUpdate;
const vendorInvoiceRoutes = require("./routes/vendorInvoiceRoutes");
const invoiceUpload = vendorInvoiceRoutes.invoiceUpload;
const paymentInvoiceUpload = vendorInvoiceRoutes.paymentInvoiceUpload;
const paymentApproveUpload = vendorInvoiceRoutes.paymentApproveUpload;
const optionalPaymentUpload = vendorInvoiceRoutes.optionalPaymentUpload;
const approvePaymentUpload = vendorInvoiceRoutes.approvePaymentUpload;
const {
  listVerticalVendorInvoices,
  listAccountsVendorInvoices,
  getVendorInvoiceById,
  assignVendorInvoiceProject,
  forwardVendorInvoiceToAccounts,
  updateVerticalVendorInvoice,
  approveVendorInvoiceWithPayment,
  resubmitVendorInvoice,
} = require("./controllers/vendorInvoiceController");
const emailAccountRoutes = require("./routes/emailAccountRoutes");
const noteRoutes = require("./routes/noteRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const ProjectCode = require("./models/ProjectCode");
const OnboardingSubmission = require("./models/OnboardingSubmission");



function attachErrorHandlers(app) {
  app.use((req, res) => {
    res.status(404).json({
      success: false,
      message: "Route not found",
    });
  });

  app.use((err, _req, res, _next) => {
    console.error("Error:", err);
    res.status(500).json({
      success: false,
      message: err.message || "Internal server error",
    });
  });
}

function registerVendorInvoiceWorkflowRoutes(app) {
  app.get("/api/vendor-invoices/accounts", protect, listAccountsVendorInvoices);
  app.get("/api/vendor-invoices/vertical", protect, listVerticalVendorInvoices);
  app.get("/api/vendor-invoices/:id/detail", protect, getVendorInvoiceById);
  app.put("/api/vendor-invoices/:id/assign-project", protect, assignVendorInvoiceProject);
  app.post(
    "/api/vendor-invoices/approve-payment/:invoiceId",
    protect,
    approvePaymentUpload,
    (req, res) => {
      req.params.id = req.params.invoiceId;
      return approveVendorInvoiceWithPayment(req, res);
    }
  );
  app.post(
    "/api/vendor-registrations/invoices/approve-payment/:invoiceId",
    protect,
    approvePaymentUpload,
    (req, res) => {
      req.params.id = req.params.invoiceId;
      return approveVendorInvoiceWithPayment(req, res);
    }
  );
  app.post("/api/vendor-invoices/:id/forward", protect, forwardVendorInvoiceToAccounts);
  app.post(
    "/api/vendor-invoices/:id/approve",
    protect,
    approvePaymentUpload,
    approveVendorInvoiceWithPayment
  );
  app.put("/api/vendor-invoices/:id/vertical-review", protect, updateVerticalVendorInvoice);
  app.get(
    "/api/vendor-registrations/invoices/accounts",
    protect,
    listAccountsVendorInvoices
  );
  app.post(
    "/api/vendor-registrations/invoices/:id/forward",
    protect,
    forwardVendorInvoiceToAccounts
  );
  app.post(
    "/api/vendor-registrations/invoices/:id/approve",
    protect,
    approvePaymentUpload,
    approveVendorInvoiceWithPayment
  );
}

function createApp(options = {}) {
  const { skipErrorHandlers = false } = options;
  const app = express();

  // Ensure uploads directories exist
  const uploadsDir = path.join(__dirname, "..", "uploads");
  const workOrdersDir = path.join(uploadsDir, "work_orders");
  const profileDir = path.join(uploadsDir, "profile");
  [uploadsDir, workOrdersDir, profileDir].forEach(d => {
    if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
  });

  app.use(cors({
   origin: [
  "http://127.0.0.1:5500",
  "http://localhost:5500",
  "http://127.0.0.1:5501",
  "http://localhost:5501",
  "http://127.0.0.1:5173",
  "http://localhost:5173",
  "http://127.0.0.1:3000",
  "http://localhost:3000",
  "http://127.0.0.1:8080",
  "http://localhost:8080",
  "http://43.231.249.169:9461",
  "https://saral.nisg.org",
  "http://saral.nisg.org"
],
    credentials: true

  }));
=======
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
>>>>>>> 44928e6f2fd840b50695d2de5a07991efeb5c750

  // ✅ Body parsers (CRITICAL)
  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ extended: true }));

<<<<<<< HEAD
  // ✅ Static uploads
=======
  // ✅ Static uploads with security headers
>>>>>>> 44928e6f2fd840b50695d2de5a07991efeb5c750
  const backendUploads = path.join(__dirname, "..", "uploads");
  const rootUploads = path.join(__dirname, "..", "..", "uploads");

  console.log(`[Static] Serving uploads from: ${backendUploads}`);
  console.log(`[Static] Serving root uploads from: ${rootUploads}`);

<<<<<<< HEAD
=======
  // Serve static files with security headers
  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Security-Policy", "default-src 'none'; img-src 'self' data:; font-src 'self'");
    next();
  });

>>>>>>> 44928e6f2fd840b50695d2de5a07991efeb5c750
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
<<<<<<< HEAD
  app.use("/api/auth", authRoutes);
=======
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
>>>>>>> 44928e6f2fd840b50695d2de5a07991efeb5c750

  // =========================
  // 📦 MAIN ROUTES
  // =========================
  app.use("/api/profile", profileRoutes);
  app.use("/api/onboarding", onboardingRoutes);
  app.use("/api/projects", projectRoutes);
  app.use("/api/offers", offerRoutes);
  app.use("/api/interviews", interviewRoutes);

  app.use("/api/payroll", payrollRoutes);
<<<<<<< HEAD
=======
  app.use("/api/attendance", attendanceRoutes);
>>>>>>> 44928e6f2fd840b50695d2de5a07991efeb5c750
  app.use("/api/email", emailRoutes);
  app.use("/api/email-accounts", emailAccountRoutes);

  app.use("/api/project-code-requests", projectCodeRequestRoutes);
  app.use("/api/project-codes", projectCodeRoutes);

<<<<<<< HEAD
  // Quick check whether this deployment supports vendor-registration update routes
  app.get("/api/meta/vendor-registration-update-v2", (_req, res) =>
    res.json({
      success: true,
      postUpdatePathPattern: "/api/vendor-registrations/update/:id",
      legacyPostUpdatePathPattern: "/api/vendor-registrations/:id/update",
    })
  );

  // Vendor multipart update (literal "update" before :id — avoids ambiguous matching on some Express setups)
  app.post("/api/vendor-registrations/update/:id", protect, handleVendorUpdate);
  app.post("/api/vendor-registrations/my-profile/update", protect, handleMyProfileUpdate);
  app.patch("/api/vendor-registrations/my-profile", protect, handleMyProfileUpdate);
  app.put("/api/vendor-registrations/my-profile", protect, handleMyProfileUpdate);

  // Vertical admin invoice review (explicit — same pattern as vendor-registrations update)
  app.get(
    "/api/vendor-registrations/invoices/vertical",
    protect,
    listVerticalVendorInvoices
  );
  app.get(
    "/api/vendor-registrations/invoices/accounts",
    protect,
    listAccountsVendorInvoices
  );
  app.put(
    "/api/vendor-registrations/invoices/:id/vertical-review",
    protect,
    updateVerticalVendorInvoice
  );
  app.use("/api/vendor-registrations", vendorRegistrationRoutes);
  // Explicit update route (multipart) — ensures update works even if nested router order differs
  app.post(
    "/api/vendor-registrations/:id/update",
    protect,
    handleVendorUpdate
  );
  registerVendorInvoiceWorkflowRoutes(app);
  app.post(
    "/api/vendor-invoices/:id/resubmit",
    protect,
    invoiceUpload,
    resubmitVendorInvoice
  );
  app.use("/api/vendor-invoices", vendorInvoiceRoutes);

=======
>>>>>>> 44928e6f2fd840b50695d2de5a07991efeb5c750
  app.use("/api/notes", noteRoutes);
  app.use("/api/notifications", notificationRoutes);

  app.use("/api/dashboard", dashboardRoutes);
  app.use("/api/jobs", jobRoutes);
<<<<<<< HEAD
=======
  app.use("/api/invoices", invoiceRoutes);
  app.use("/api/invoice-details", invoiceDetailRoutes);
  app.use("/api/bank-details", bankDetailRoutes);
>>>>>>> 44928e6f2fd840b50695d2de5a07991efeb5c750

  // ── GET /api/designations/:projectCode ──
  app.get("/api/designations/:projectCode", async (req, res) => {
    try {
      const Project = require("./models/Project");
<<<<<<< HEAD
      const project = await Project.findOne({ projectCode: req.params.projectCode }).lean();

      let defaultEdu = "";
      let defaultExp = "";
      let projectDesignations = [];

      if (project) {
        defaultEdu = project.educationalQualificationRequired || "";
        defaultExp = project.relevantExperienceRequired || "";
        
        let desigRaw = project.designation || "";
        if (typeof desigRaw === 'string') {
          projectDesignations = desigRaw.split("|||").map(d => d.trim()).filter(Boolean);
        } else if (Array.isArray(desigRaw)) {
          projectDesignations = desigRaw;
        }
      }

      const records = await OnboardingSubmission.find(
        { projectCode: req.params.projectCode },
        { employeeDesignation: 1, educationQualRequired: 1, relevantExpRequired: 1 }
      ).lean();

      const designations = [...new Set([
=======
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
>>>>>>> 44928e6f2fd840b50695d2de5a07991efeb5c750
        ...projectDesignations,
        ...records
          .map(r => r.employeeDesignation)
          .filter(d => d && String(d).trim())
      ])];

<<<<<<< HEAD
      // Build per-designation requirements
      const requirementsByDesignation = {};
      
      // First populate defaults from project for ALL designations
      designations.forEach(d => {
        requirementsByDesignation[d] = {
          educationQual: defaultEdu,
          relevantExp: defaultExp
        };
      });

      // Then overwrite with specific onboarding submission requirements if they exist
      records.forEach(r => {
        if (r.employeeDesignation && (r.educationQualRequired || r.relevantExpRequired)) {
          requirementsByDesignation[r.employeeDesignation] = {
            educationQual: r.educationQualRequired || requirementsByDesignation[r.employeeDesignation].educationQual,
            relevantExp: r.relevantExpRequired || requirementsByDesignation[r.employeeDesignation].relevantExp
=======
      // Overwrite with specific onboarding submission requirements if they exist
      records.forEach(r => {
        if (r.employeeDesignation && (r.educationQualRequired || r.relevantExpRequired)) {
          const existing = requirementsByDesignation[r.employeeDesignation] || {};
          requirementsByDesignation[r.employeeDesignation] = {
            educationQual: r.educationQualRequired || existing.educationQual || "",
            relevantExp:   r.relevantExpRequired   || existing.relevantExp   || "",
            workLoc:       r.workLocation           || existing.workLoc       || "",
            jobResp:       existing.jobResp || ""
>>>>>>> 44928e6f2fd840b50695d2de5a07991efeb5c750
          };
        }
      });

<<<<<<< HEAD
      res.json({ success: true, designations, requirementsByDesignation });
=======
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
>>>>>>> 44928e6f2fd840b50695d2de5a07991efeb5c750
    } catch (err) {
      console.error("[designations]", err);
      res.status(500).json({ success: false, message: err.message });
    }
  });


<<<<<<< HEAD



  if (!skipErrorHandlers) {
    attachErrorHandlers(app);
  }
=======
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
>>>>>>> 44928e6f2fd840b50695d2de5a07991efeb5c750

  return app;
}

<<<<<<< HEAD
module.exports = { createApp, attachErrorHandlers, registerVendorInvoiceWorkflowRoutes };
=======
module.exports = { createApp };
>>>>>>> 44928e6f2fd840b50695d2de5a07991efeb5c750
