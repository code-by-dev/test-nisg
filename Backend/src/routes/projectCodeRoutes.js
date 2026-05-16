const express = require("express");
const router = express.Router();
const multer = require("multer");
const ProjectCode = require("../models/ProjectCode");
const ProjectCodeRequest = require("../models/ProjectCodeRequest");
const User = require("../models/User");
const { protect } = require("../middleware/auth");
const { saveFileToMongo } = require("../config/multer");


// ── Multer config: Memory storage (files go to MongoDB) ──
const storage = multer.memoryStorage();
const upload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024 } });

// ── Helper: get the next sequential 4-digit suffix (starts at 0101) ──
async function getNextRunningNumber() {
  const all = await ProjectCode.find().lean();
  let maxNum = 100;
  all.forEach(doc => {
    const code = doc.generatedCode || doc["Project Code"] || doc.projectCode || "";
    if (code && typeof code === 'string' && code.length >= 4) {
      const lastFour = parseInt(code.slice(-4), 10);
      if (!isNaN(lastFour) && lastFour > maxNum) maxNum = lastFour;
    }
  });
  return String(maxNum + 1).padStart(4, "0");
}

function getBaseAbbr(baseLocation) {
  const map = { delhi: "DL", hyderabad: "HY", telangana: "TG" };
  const bl = (baseLocation || "").toLowerCase().trim();
  return map[bl] || (baseLocation || "").substring(0, 2).toUpperCase();
}

// ── GET /api/project-codes (Lists all approved project codes)
router.get("/", protect, async (req, res) => {
  try {
    const filter = {};

    // Role-based visibility filtering
    const adminRoles = ["HR Admin", "HR User", "HR", "Project Admin", "Admin", "System Admin", "Vertical Admin", "Vertical Head", "Accounts", "IT Admin", "Office Admin"];
    const isPowerUser = adminRoles.includes(req.userRole);

    if (!isPowerUser) {
      // Non-admins only see their own project codes
      filter.submittedByEmail = { $regex: new RegExp(`^${req.user.email}$`, "i") };
    } else if (["Vertical Admin", "Vertical Head"].includes(req.userRole)) {
       // Vertical management specific logic: 
       // 1. If selection not completed, show ALL approved projects
       // 2. If selection completed, show claimed + self-created
       if (req.user.projectSelectionCompleted) {
         filter.$or = [
           { submittedByEmail: { $regex: new RegExp(`^${req.user.email}$`, "i") } },
           { _id: { $in: req.user.claimedProjectIds || [] } }
         ];
       }
       // Note: if projectSelectionCompleted is false, filter remains empty {}, showing ALL.
    }

    const list = await ProjectCode.find(filter).sort({ createdAt: -1 }).lean();

    // Roles that can see all columns
    const fullAccessRoles = ["HR Admin", "Accounts"];
    const isFullAccess = fullAccessRoles.includes(req.userRole);
    
    // Vertical Admin can see full details only for their own projects (My Projects)
    const isVerticalAdmin = req.userRole === "Vertical Admin";

    // Normalize and then sort by the last 4 digits of the project code
    const normalized = list.map(item => {
      const isOwner = (item.submittedByEmail || "").toLowerCase() === (req.user.email || "").toLowerCase();
      
      const normalizedItem = {
        ...item,
        projectName: item.projectName || item["Project Name"] || "",
        projectShortForm: item.projectShortForm || "",
        generatedCode: item.generatedCode || item["Project Code"] || "",
        client: item.client || item["Client Name"] || item["Client"] || "",
        ministryState: item.ministryState || item["Ministry/State"] || item["Ministry / State"] || "",
        baseLocation: item.baseLocation || item["Base Location"] || "",
        country: item.country || item["Country"] || "",
        billingState: item.billingState || item["Billing State"] || "",
        startYear: item.startYear || item["Start Year"] || "",
        buCode: item.buCode || item["BU Code"] || "",
        accountManager: item.accountManager || item["Account Manager"] || "",
        reportingManager: item.reportingManager || item["Reporting Manager"] || "",
        workOrderUrl: item.workOrderPath || item.workOrderUrl || item.workOrder || "",
        workOrderPath: item.workOrderPath || "",
      };

      // Security: Hide sensitive fields if not authorized
      // Vertical Admin sees full table for their own projects, but restricted for others
      // Exception: If selection is not completed, they see full table for initial selection
      const selectionCompleted = req.user.projectSelectionCompleted;
      if (!isFullAccess && !(isVerticalAdmin && (isOwner || !selectionCompleted))) {
        delete normalizedItem.revenueBooked;
        delete normalizedItem.period;
        delete normalizedItem.workOrderPath;
        delete normalizedItem.workOrderUrl;
      }

      return normalizedItem;
    }).sort((a, b) => {
      const numA = parseInt((a.generatedCode || "").slice(-4), 10) || 0;
      const numB = parseInt((b.generatedCode || "").slice(-4), 10) || 0;
      return numB - numA;
    });
    res.json({ success: true, requests: normalized });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── POST /api/project-codes (Directly save an approved project code)
router.post("/", protect, upload.single("workOrder"), async (req, res) => {
  try {
    const data = req.body || {};

    // Auto-populate from logged-in user if not already set (e.g. from a request migration)
    if (!data.submittedByEmail) {
      data.submittedBy = req.user.employeeName;
      data.submittedByEmail = req.user.email;
    }

    // Save uploaded file to MongoDB
    if (req.file) {
      const saved = await saveFileToMongo(req.file, {
        category: "work_order",
        relatedEntityType: "ProjectCode",
      });
      data.workOrderPath = `/api/files/view/${saved._id}`;
    }
    if (!data.generatedCode) {
      const baseLocation = getBaseAbbr(data.baseLocation);
      const country = (data.country || "IN").substring(0, 2).toUpperCase();
      const billingState = data.billingState || "";
      const year = data.startYear ? String(data.startYear).substring(2, 4) : "";
      const bucode = (data.buCode || "").substring(0, 4).toUpperCase();
      const runningNumber = await getNextRunningNumber();
      data.generatedCode = `${baseLocation}${country}${billingState}${year}${bucode}${runningNumber}`;
    }
    const doc = await ProjectCode.create(data);
    if (data.requestId && data.requestId !== 'undefined' && data.requestId !== 'null') {
      try {
        await ProjectCodeRequest.findByIdAndDelete(data.requestId);
      } catch (e) {
        console.error("[Backend] Error deleting request:", e);
      }
    }
    res.json({ success: true, request: doc });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── PATCH /api/project-codes/:id/financials (Accounts only — update revenueBooked & period)
router.patch("/:id/financials", protect, async (req, res) => {
  try {
    const { revenueBooked, period } = req.body || {};
    // Restrict to Accounts or Admin roles
    const authorizedRoles = ["Accounts", "Admin", "System Admin", "Project Admin", "HR Admin"];
    if (!authorizedRoles.includes(req.userRole)) {
      return res.status(403).json({ success: false, message: "Forbidden: Not authorized to update financials" });
    }

    if (revenueBooked && !/^[0-9,]*$/.test(revenueBooked)) {
      return res.status(400).json({ success: false, message: "Invalid Revenue format. Only numbers and commas allowed." });
    }

    const updated = await ProjectCode.findByIdAndUpdate(
      req.params.id,
      { $set: { revenueBooked: revenueBooked || "", period: period || "" } },
      { new: true, runValidators: false }
    ).lean();

    if (!updated) {
      return res.status(404).json({ success: false, message: "Project code not found" });
    }

    res.json({ success: true, request: updated });
  } catch (err) {
    console.error("[financials PATCH]", err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── POST /api/project-codes/claim (Vertical Admin only — save initial project selection)
router.post("/claim", protect, async (req, res) => {
  try {
    console.log("[Claim] Debug - User Email:", req.user?.email);
    console.log("[Claim] Debug - req.userRole (from header):", req.userRole);
    console.log("[Claim] Debug - employeeType (from DB):", req.user?.employeeType);
    console.log("[Claim] Debug - roles (from DB):", req.user?.roles);

    const allowed = ["Vertical Admin", "Vertical Head", "Admin", "System Admin", "HR Admin"];
    const currentRole = (req.userRole || "").trim().toLowerCase();
    const dbRole = (req.user?.employeeType || "").trim().toLowerCase();
    const allUserRoles = req.user?.roles || [];
    
    // Check if current session role, primary type, OR any role in the profile list is allowed
    const isAuthorized = allowed.some(r => r.toLowerCase() === currentRole) ||
                         allowed.some(r => r.toLowerCase() === dbRole) ||
                         allUserRoles.some(r => allowed.includes(r));

    if (!isAuthorized) {
      return res.status(403).json({ 
        success: false, 
        message: `Forbidden: Not authorized to claim projects. Your role: ${req.userRole}, Type: ${req.user?.employeeType}` 
      });
    }

    const { projectIds } = req.body || {};
    if (!Array.isArray(projectIds)) {
      return res.status(400).json({ success: false, message: "Project IDs must be an array" });
    }

    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ success: false, message: "User not found" });

    user.claimedProjectIds = projectIds;
    user.projectSelectionCompleted = true;
    await user.save();

    res.json({ success: true, message: "Projects claimed successfully" });
  } catch (err) {
    console.error("[claim POST]", err);
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
