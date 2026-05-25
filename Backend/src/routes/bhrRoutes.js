const express = require("express");
const router = express.Router();
const { protect } = require("../middleware/auth");
const { authorizeRole } = require("../middleware/authorizeRole");

// Import controllers
const invoiceController = require("../controllers/invoiceController");
const payrollController = require("../controllers/payrollController");
const onboardingController = require("../controllers/onboardingController");

// ============================================================
// BHR MIDDLEWARE - Verify BHR Role
// ============================================================

// Middleware chain: authentication + BHR role authorization

// ============================================================
// BHR PROJECT ROUTES
// ============================================================

/**
 * GET /api/bhr/projects
 * Get list of projects accessible to BHR user
 */
router.get("/projects", protect, authorizeRole("BHR"), async (req, res) => {
  try {
    const ProjectCode = require("../models/ProjectCode");
    const projects = await ProjectCode.find({ isActive: true }).select(
      "projectCode clientName status"
    );
    res.status(200).json({
      success: true,
      data: projects
    });
  } catch (error) {
    console.error("Error fetching BHR projects:", error);
    res.status(500).json({
      success: false,
      message: "Error fetching projects"
    });
  }
});

// ============================================================
// BHR INVOICE ROUTES
// ============================================================

/**
 * GET /api/bhr/invoice
 * Get list of invoices created by BHR user
 */
router.get("/invoice", protect, authorizeRole("BHR"), invoiceController.getInvoices);

/**
 * GET /api/bhr/invoice/:id
 * Get specific invoice details
 */
router.get("/invoice/:id", protect, authorizeRole("BHR"), invoiceController.getInvoiceById);

/**
 * POST /api/bhr/invoice
 * Create new invoice
 */
router.post("/invoice", protect, authorizeRole("BHR"), invoiceController.createInvoice);

/**
 * GET /api/bhr/invoice/projects
 * Get list of projects for invoice creation
 */
router.get("/invoice/projects", protect, authorizeRole("BHR"), async (req, res) => {
  try {
    const ProjectCode = require("../models/ProjectCode");
    const projects = await ProjectCode.find({ isActive: true }).select(
      "projectCode clientName"
    );
    res.status(200).json({
      success: true,
      data: projects
    });
  } catch (error) {
    console.error("Error fetching BHR invoice projects:", error);
    res.status(500).json({
      success: false,
      message: "Error fetching projects"
    });
  }
});

/**
 * GET /api/bhr/invoice/employees/:projectCode
 * Get employees for a specific project
 */
router.get("/invoice/employees/:projectCode", protect, authorizeRole("BHR"), async (req, res) => {
  try {
    const OnboardingSubmission = require("../models/OnboardingSubmission");
    const employees = await OnboardingSubmission.find({
      projectCode: req.params.projectCode
    }).select("employeeName employeeCode designation");
    res.status(200).json({
      success: true,
      data: employees
    });
  } catch (error) {
    console.error("Error fetching BHR employees:", error);
    res.status(500).json({
      success: false,
      message: "Error fetching employees"
    });
  }
});

// ============================================================
// BHR PAYROLL ROUTES
// ============================================================

/**
 * GET /api/bhr/payroll
 * Get list of payroll entries
 */
router.get("/payroll", protect, authorizeRole("BHR"), payrollController.getPayrollHistory);

/**
 * POST /api/bhr/payroll
 * Create/Update new payroll entry
 */
router.post("/payroll", protect, authorizeRole("BHR"), payrollController.updatePayrollEntry);

/**
 * GET /api/bhr/payroll/input
 * Get payroll input form data
 */
router.get("/payroll/input", protect, authorizeRole("BHR"), async (req, res) => {
  try {
    res.status(200).json({
      success: true,
      message: "Payroll input endpoint"
    });
  } catch (error) {
    console.error("Error in payroll input:", error);
    res.status(500).json({
      success: false,
      message: "Error accessing payroll input"
    });
  }
});

// ============================================================
// BHR ONBOARDING ROUTES
// ============================================================

/**
 * GET /api/bhr/onboarding
 * Get list of onboarding submissions
 */
router.get("/onboarding", protect, authorizeRole("BHR"), onboardingController.listOnboarding);

/**
 * POST /api/bhr/onboarding
 * Create new onboarding submission
 */
router.post("/onboarding", protect, authorizeRole("BHR"), onboardingController.submitOnboarding);

/**
 * GET /api/bhr/onboarding/form
 * Get onboarding form data
 */
router.get("/onboarding/form", protect, authorizeRole("BHR"), async (req, res) => {
  try {
    res.status(200).json({
      success: true,
      message: "Onboarding form endpoint"
    });
  } catch (error) {
    console.error("Error in onboarding form:", error);
    res.status(500).json({
      success: false,
      message: "Error accessing onboarding form"
    });
  }
});

module.exports = router;
