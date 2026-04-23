const express = require("express");
const router  = express.Router();
const ProjectCodeRequest = require("../models/ProjectCodeRequest");
const ProjectCode = require("../models/ProjectCode");
const multer = require("multer");
const path = require("path");
const fs = require("fs");

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = path.join(__dirname, "..", "..", "uploads", "work_orders");
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    cb(null, `work_order_${Date.now()}${path.extname(file.originalname)}`);
  }
});
const upload = multer({ storage });

// ── Helper: get the next sequential 4-digit suffix (starts at 0101) ──
async function getNextRunningNumber() {
  // Fetch existing codes from both collections to avoid collisions
  const requests = await ProjectCodeRequest.find({ generatedCode: { $ne: "" } })
    .select("generatedCode").lean();
  const approved = await ProjectCode.find({ generatedCode: { $ne: "" } })
    .select("generatedCode").lean();

  const all = [...requests, ...approved];

  let maxNum = 100; // so first = 0101
  all.forEach(doc => {
    const code = doc.generatedCode || "";
    if (code.length >= 4) {
      const lastFour = parseInt(code.slice(-4), 10);
      if (!isNaN(lastFour) && lastFour > maxNum) maxNum = lastFour;
    }
  });

  return String(maxNum + 1).padStart(4, "0");
}

// ── Location abbreviation helper ──
function getBaseAbbr(baseLocation) {
  const map = { delhi: "DL", hyderabad: "HY", telangana: "TG" };
  const bl = (baseLocation || "").toLowerCase().trim();
  return map[bl] || (baseLocation || "").substring(0, 2).toUpperCase();
}

// ── POST /api/project-code-requests  (vertical admin submits a request)
router.post("/", upload.single("workOrder"), async (req, res) => {
  try {
    const data = req.body || {};

    if (req.file) {
      data.workOrderPath = "uploads/work_orders/" + req.file.filename;
    }

    // Generate project code on creation if not provided by frontend
    if (!data.generatedCode) {
      const baseLocation = getBaseAbbr(data.baseLocation);
      const country      = (data.country || "IN").substring(0, 2).toUpperCase();
      const billingState = data.billingState || "";
      const year         = data.startYear ? String(data.startYear).substring(2, 4) : "";
      const bucode       = (data.buCode || "").substring(0, 4).toUpperCase();
      const runningNumber = await getNextRunningNumber(); // sequential from 0101
      data.generatedCode = `${baseLocation}${country}${billingState}${year}${bucode}${runningNumber}`;
    }

    const doc = await ProjectCodeRequest.create(data);
    res.json({ success: true, request: doc });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── GET /api/project-code-requests  (HR Admin lists all; ?status=approved to filter)
router.get("/", async (req, res) => {
  try {
    const filter = {};
    if (req.query.status) filter.status = req.query.status;
    const list = await ProjectCodeRequest.find(filter).sort({ createdAt: -1 });
    res.json({ success: true, requests: list });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── GET /api/project-code-requests/:id  (view one)
router.get("/:id", async (req, res) => {
  try {
    const doc = await ProjectCodeRequest.findById(req.params.id);
    if (!doc) return res.status(404).json({ success: false, message: "Not found" });
    res.json({ success: true, request: doc });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── PATCH /api/project-code-requests/:id/approve
router.patch("/:id/approve", async (req, res) => {
  try {
    const doc = await ProjectCodeRequest.findById(req.params.id);
    if (!doc) return res.status(404).json({ success: false, message: "Not found" });

    // Generate project code on approval if not already set
    if (!doc.generatedCode) {
      const baseLocation  = getBaseAbbr(doc.baseLocation);
      const country       = (doc.country || "IN").substring(0, 2).toUpperCase();
      const billingState  = doc.billingState || "";
      const year          = doc.startYear ? String(doc.startYear).substring(2, 4) : "";
      const bucode        = (doc.buCode || "").substring(0, 4).toUpperCase();
      const runningNumber = await getNextRunningNumber(); // sequential from 0101
      doc.generatedCode   = `${baseLocation}${country}${billingState}${year}${bucode}${runningNumber}`;
    }

    // Allow override from request body if explicitly passed
    if (req.body && req.body.generatedCode) {
      doc.generatedCode = req.body.generatedCode;
    }

    // Move to ProjectCode table
    const approvedCodeDoc = await ProjectCode.create({
      ministryState: doc.ministryState,
      client: doc.client,
      projectName: doc.projectName,
      projectShortForm: doc.projectShortForm,
      baseLocation: doc.baseLocation,
      country: doc.country,
      billingState: doc.billingState,
      startYear: doc.startYear,
      buCode: doc.buCode,
      accountManager: doc.accountManager,
      reportingManager: doc.reportingManager,
      generatedCode: doc.generatedCode,
      submittedBy: doc.submittedBy,
      submittedByEmail: doc.submittedByEmail,
      workOrderPath: doc.workOrderPath
    });

    // Remove from the requests table since it's now approved
    await ProjectCodeRequest.findByIdAndDelete(req.params.id);

    res.json({ success: true, request: approvedCodeDoc });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── PATCH /api/project-code-requests/:id/reject
router.patch("/:id/reject", async (req, res) => {
  try {
    const doc = await ProjectCodeRequest.findById(req.params.id);
    if (!doc) return res.status(404).json({ success: false, message: "Not found" });

    doc.status = "rejected";
    doc.rejectionReason = req.body.reason || "";
    await doc.save();

    res.json({ success: true, request: doc });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});
 
// ── PATCH /api/project-code-requests/:id  (update and resubmit)
router.patch("/:id", upload.single("workOrder"), async (req, res) => {
  try {
    const { _id, ...updateData } = req.body;
    
    if (req.file) {
      updateData.workOrderPath = "uploads/work_orders/" + req.file.filename;
    }

    const doc = await ProjectCodeRequest.findByIdAndUpdate(
      req.params.id,
      { ...updateData, status: "pending" },
      { new: true, runValidators: true }
    );
    if (!doc) return res.status(404).json({ success: false, message: "Request not found" });
    res.json({ success: true, request: doc });
  } catch (err) {
    console.error("Update error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── DELETE /api/project-code-requests/:id
router.delete("/:id", async (req, res) => {
  try {
    const doc = await ProjectCodeRequest.findByIdAndDelete(req.params.id);
    if (!doc) return res.status(404).json({ success: false, message: "Not found" });
    res.json({ success: true, message: "Deleted successfully" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
