const express = require("express");
const router = express.Router();
const multer = require("multer");
const ExcelJS = require("exceljs");
const ProjectCode = require("../models/ProjectCode");
const ProjectCodeRequest = require("../models/ProjectCodeRequest");
const User = require("../models/User");
const { protect } = require("../middleware/auth");
const { saveFileToMongo } = require("../config/multer");
const mongoose = require("mongoose");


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

// ── GET /api/project-codes/export (Optimized export API query)
router.get("/export", protect, async (req, res) => {
  try {
    const { search, fy, tab } = req.query;
    const filter = {};
    const andConditions = [];

    // Role-based visibility filtering
    const adminRoles = ["HR Admin", "HR User", "HR", "Project Admin", "Admin", "System Admin", "Vertical Admin", "Vertical Head", "Accounts", "IT Admin", "Office Admin", "BHR", "BHR User"];
    const isPowerUser = adminRoles.includes(req.userRole);

    if (!isPowerUser) {
      andConditions.push({ submittedByEmail: { $regex: new RegExp(`^${req.user.email}$`, "i") } });
    }

    if (tab === 'my') {
      andConditions.push({ submittedByEmail: { $regex: new RegExp(`^${req.user.email}$`, "i") } });
    }

    if (fy && fy !== 'all') {
      andConditions.push({
        $or: [
          { period: fy },
          { revenueBooked: { $elemMatch: { fy: fy } } },
          { revenueBooked: { $size: 0 } },
          { revenueBooked: { $exists: false } }
        ]
      });
    }

    if (search) {
      const searchRegex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      andConditions.push({
        $or: [
          { projectName: searchRegex },
          { generatedCode: searchRegex },
          { accountManager: searchRegex },
          { reportingManager: searchRegex },
          { period: searchRegex }
        ]
      });
    }

    if (andConditions.length > 0) {
      filter.$and = andConditions;
    }

    // Roles that can see all columns
    const fullAccessRoles = ["HR Admin", "Accounts"];
    const isFullAccess = fullAccessRoles.includes(req.userRole);
    
    // Vertical Admin can see full details only for their own projects (My Projects)
    const isVerticalAdmin = req.userRole === "Vertical Admin";
    const showFinancials = isFullAccess || (isVerticalAdmin && tab === 'my');

    // Return only required fields for export
    const projection = {
      projectName: 1,
      generatedCode: 1,
      client: 1,
      ministryState: 1,
      projectShortForm: 1,
      baseLocation: 1,
      country: 1,
      billingState: 1,
      startYear: 1,
      buCode: 1,
      accountManager: 1,
      reportingManager: 1,
    };

    if (showFinancials) {
      projection.revenueBooked = 1;
      projection.period = 1;
    }

    // Optimized MongoDB query with lean() and projection
    const list = await ProjectCode.find(filter, projection).sort({ createdAt: -1 }).lean();

    // Normalize and sort by last 4 digits of project code
    const normalized = list.map(item => {
      const normalizedItem = {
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
      };

      if (showFinancials) {
        const revenueBookedArr = Array.isArray(item.revenueBooked) ? item.revenueBooked : [];
        if (fy && fy !== 'all') {
          const entry = revenueBookedArr.find(r => r.fy === fy);
          normalizedItem.revenueBooked = entry ? entry.amount : "";
          normalizedItem.period = fy;
        } else {
          const sum = revenueBookedArr.reduce((s, r) => s + (Number(r.amount) || 0), 0);
          normalizedItem.revenueBooked = sum > 0 ? sum : "";
          normalizedItem.period = "Multiple";
        }
      }

      return normalizedItem;
    }).sort((a, b) => {
      const numA = parseInt((a.generatedCode || "").slice(-4), 10) || 0;
      const numB = parseInt((b.generatedCode || "").slice(-4), 10) || 0;
      return numB - numA;
    });

    // Create Excel Workbook
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("Project Codes");

    const columns = [
      { header: "Ministry/State", key: "ministryState", width: 20 },
      { header: "Project Name", key: "projectName", width: 25 },
      { header: "Project Code", key: "generatedCode", width: 20 },
      { header: "Client", key: "client", width: 20 },
      { header: "Project Short Name", key: "projectShortForm", width: 20 },
      { header: "Base Location", key: "baseLocation", width: 15 },
      { header: "Country", key: "country", width: 10 },
      { header: "Billing State", key: "billingState", width: 15 },
      { header: "Start Year", key: "startYear", width: 12 },
      { header: "BU Code", key: "buCode", width: 12 }
    ];

    if (showFinancials) {
      columns.push(
        { header: "Revenue Booked", key: "revenueBooked", width: 15 },
        { header: "Period", key: "period", width: 15 }
      );
    }

    columns.push(
      { header: "Account Manager", key: "accountManager", width: 20 },
      { header: "Reporting Manager", key: "reportingManager", width: 20 }
    );

    worksheet.columns = columns;

    normalized.forEach(item => {
      worksheet.addRow(item);
    });

    worksheet.getRow(1).font = { bold: true };

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader(
      "Content-Disposition",
      `attachment; filename=NISG_Project_Codes_${new Date().toISOString().slice(0, 10)}.xlsx`
    );

    await workbook.xlsx.write(res);
    res.end();
  } catch (err) {
    console.error("[Export Error]", err);
    res.status(500).json({ success: false, message: "Export failed: " + err.message });
  }
});

// ── GET /api/project-codes (Lists all approved project codes)
router.get("/", protect, async (req, res) => {
  try {
    const filter = {};

    // Role-based visibility filtering
    const adminRoles = ["HR Admin", "HR User", "HR", "Project Admin", "Admin", "System Admin", "Vertical Admin", "Vertical Head", "Accounts", "IT Admin", "Office Admin", "BHR", "BHR User"];
    const isPowerUser = adminRoles.includes(req.userRole);

    if (!isPowerUser) {
      // Non-admins only see their own project codes
      filter.submittedByEmail = { $regex: new RegExp(`^${req.user.email}$`, "i") };
    }
    // Vertical Admin / Vertical Head: NO server-side filtering.
    // They always receive ALL approved projects.
    // "My Projects" filtering is handled entirely on the frontend (Vertical Admin only).
    // Vertical Head sees only "All Projects" (IT Admin-like view).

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

      // Security: Hide sensitive fields for non-privileged roles
      // Vertical Admin: keeps all fields — frontend controls per-tab column visibility
      // Vertical Head: strip sensitive fields (IT Admin-like read-only view)
      const isVerticalHead = req.userRole === "Vertical Head";
      if (!isFullAccess && !isVerticalAdmin) {
        // Vertical Head and other non-admin roles: strip sensitive fields
        delete normalizedItem.revenueBooked;
        delete normalizedItem.period;
        
        // Keep workOrderPath and workOrderUrl for admin-like roles and the creator
        const adminRoles = ["HR Admin", "HR User", "HR", "Project Admin", "Admin", "System Admin", "Vertical Admin", "Vertical Head", "Accounts", "IT Admin", "Office Admin", "BHR", "BHR User"];
        const isOwner = (item.submittedByEmail || "").toLowerCase() === (req.user.email || "").toLowerCase();
        if (!adminRoles.includes(req.userRole) && !isOwner) {
          delete normalizedItem.workOrderPath;
          delete normalizedItem.workOrderUrl;
        }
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

// ── Helper: Check for duplicate project code ──
async function checkIsDuplicate(data) {
  const fields = ['client', 'projectName'];

  // To implement the exact AND logic across all fields with $or sub-conditions (for legacy keys), we use $and
  const andQuery = { $and: [] };
  for (const field of fields) {
    const val = (data[field] || '').toString().trim();
    const valRegex = { $regex: `^${val.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' };
    
    let fieldOr = [];
    if (field === 'ministryState') fieldOr = [{ ministryState: valRegex }, { "Ministry/State": valRegex }, { "Ministry / State": valRegex }];
    else if (field === 'client') fieldOr = [{ client: valRegex }, { "Client Name": valRegex }, { "Client": valRegex }];
    else if (field === 'projectName') fieldOr = [{ projectName: valRegex }, { "Project Name": valRegex }];
    else if (field === 'baseLocation') fieldOr = [{ baseLocation: valRegex }, { "Base Location": valRegex }];
    else if (field === 'country') fieldOr = [{ country: valRegex }, { "Country": valRegex }];
    else if (field === 'billingState') fieldOr = [{ billingState: valRegex }, { "Billing State": valRegex }];
    else if (field === 'startYear') fieldOr = [{ startYear: valRegex }, { "Start Year": valRegex }];
    else if (field === 'buCode') fieldOr = [{ buCode: valRegex }, { "BU Code": valRegex }];
    else if (field === 'accountManager') fieldOr = [{ accountManager: valRegex }, { "Account Manager": valRegex }];
    else if (field === 'reportingManager') fieldOr = [{ reportingManager: valRegex }, { "Reporting Manager": valRegex }];
    else fieldOr = [{ [field]: valRegex }];
    
    andQuery.$and.push({ $or: fieldOr });
  }

  const existing = await ProjectCode.findOne(andQuery);

  if (existing) {
    const existingCode = existing.generatedCode || existing["Project Code"] || existing.projectCode || "";
    return { isDuplicate: true, matchingCode: existingCode };
  }
  
  return { isDuplicate: false };
}

// ── POST /api/project-codes/check-duplicate (Check if a duplicate exists)
router.post("/check-duplicate", protect, async (req, res) => {
  try {
    const data = req.body || {};
    const result = await checkIsDuplicate(data);
    res.json(result);
  } catch (err) {
    console.error("[Check Duplicate Error]", err);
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

    if (data.forceSave !== "true" && data.forceSave !== true) {
      const dupCheck = await checkIsDuplicate(data);
      if (dupCheck.isDuplicate) {
        return res.status(409).json({
          success: false,
          error: "duplicate",
          matchingCode: dupCheck.matchingCode,
          message: "A project with the same details already exists."
        });
      }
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
    const { fy, amount } = req.body || {};
    // Restrict to Accounts or Admin roles
    const authorizedRoles = ["Accounts", "Admin", "System Admin", "Project Admin", "HR Admin"];
    if (!authorizedRoles.includes(req.userRole)) {
      return res.status(403).json({ success: false, message: "Forbidden: Not authorized to update financials" });
    }

    const docId = req.params.id;
    // Use native collection to bypass Mongoose CastError if revenueBooked is a string in DB
    const collection = mongoose.connection.collection("projectcodes");
    const rawProject = await collection.findOne({ _id: new mongoose.Types.ObjectId(docId) });
    
    if (!rawProject) {
      return res.status(404).json({ success: false, message: "Project code not found" });
    }

    let revenueArr = [];
    if (Array.isArray(rawProject.revenueBooked)) {
      revenueArr = rawProject.revenueBooked;
    } else if (rawProject.revenueBooked !== undefined && rawProject.revenueBooked !== null) {
      const legacyAmount = parseFloat(rawProject.revenueBooked);
      if (!isNaN(legacyAmount) && legacyAmount > 0) {
        revenueArr = [{ fy: "Legacy", amount: legacyAmount }];
      }
    }

    if (fy && amount !== undefined && !isNaN(amount)) {
      const existing = revenueArr.find(r => r.fy === fy);
      if (existing) {
        existing.amount = amount;
      } else {
        revenueArr.push({ fy, amount });
      }

      // Sort revenueBooked array (Oldest -> Latest)
      revenueArr.sort((a, b) => {
        const getYear = (fyStr) => {
          const match = (fyStr || "").match(/^(\d{4})/);
          return match ? parseInt(match[1], 10) : 0;
        };
        return getYear(a.fy) - getYear(b.fy);
      });
      
      await collection.updateOne(
        { _id: new mongoose.Types.ObjectId(docId) },
        { $set: { revenueBooked: revenueArr, period: fy } }
      );
    }

    res.json({ success: true });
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
