const express = require("express");
const router = express.Router();
const multer = require("multer");
const ProjectCode = require("../models/ProjectCode");
const ProjectCodeRequest = require("../models/ProjectCodeRequest");
const { saveFileToMongo } = require("../config/multer");
const { protect } = require("../middleware/auth");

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
router.get("/", async (req, res) => {
  try {
    const list = await ProjectCode.find().sort({ createdAt: -1 }).lean();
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
      revenueBooked: item.revenueBooked || "",
      period: item.period || "",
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
