<<<<<<< HEAD
const express = require("express");
const router = express.Router();
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const ProjectCode = require("../models/ProjectCode");
const ProjectCodeRequest = require("../models/ProjectCodeRequest");
const { protect } = require("../middleware/auth");

// ── Multer config for work order uploads ──
const storage = multer.diskStorage({
  destination: function (_req, _file, cb) {
    const dir = path.join(__dirname, "..", "..", "uploads", "work_orders");
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: function (_req, file, cb) {
    const unique = Date.now() + "-" + Math.round(Math.random() * 1e6);
    cb(null, "workorder-" + unique + path.extname(file.originalname));
  }
});
const upload = multer({ storage });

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
router.get("/", async (req, res) => {
  try {
    const list = await ProjectCode.find().sort({ createdAt: -1 }).lean();

    // Normalize and then sort by the last 4 digits of the project code
    const normalized = list.map(item => ({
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
      revenueBooked: item.revenueBooked || "",
      period: item.period || "",
    })).sort((a, b) => {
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
router.post("/", upload.single("workOrder"), async (req, res) => {
  try {
    const data = req.body || {};

    // Attach uploaded file URL if present
    if (req.file) {
      data.workOrderPath = "uploads/work_orders/" + req.file.filename;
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

    // If this came from a request (e.g., updating a rejected request), remove the old request
    if (data.requestId && data.requestId !== 'undefined' && data.requestId !== 'null') {
      try {
        await ProjectCodeRequest.findByIdAndDelete(data.requestId);
        console.log(`[Backend] Deleted old request ID: ${data.requestId}`);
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

module.exports = router;
=======
const express = require("express");
const router = express.Router();
const multer = require("multer");
const ProjectCode = require("../models/ProjectCode");
const ProjectCodeRequest = require("../models/ProjectCodeRequest");
const { saveFileToMongo } = require("../config/multer");

// Memory storage — files go to MongoDB, not disk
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
router.get("/", async (req, res) => {
  try {
    const list = await ProjectCode.find().sort({ createdAt: -1 }).lean();

    // Normalize and then sort by the last 4 digits of the project code
    const normalized = list.map(item => ({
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
    })).sort((a, b) => {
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
router.post("/", upload.single("workOrder"), async (req, res) => {
  try {
    const data = req.body || {};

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

    // If this came from a request (e.g., updating a rejected request), remove the old request
    if (data.requestId && data.requestId !== 'undefined' && data.requestId !== 'null') {
      try {
        await ProjectCodeRequest.findByIdAndDelete(data.requestId);
        console.log(`[Backend] Deleted old request ID: ${data.requestId}`);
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

module.exports = router;
>>>>>>> 5a65dbe3c00ed0f21a73e9ad537e1431cfcef2ab
