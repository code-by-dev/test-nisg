const BankDetail = require("../models/BankDetail");

// GET /api/bank-details  — get all bank details
exports.getAllBankDetails = async (req, res) => {
  try {
    const records = await BankDetail.find().lean();
    res.json({ success: true, bankDetails: records });
  } catch (err) {
    console.error("[bankDetails] list:", err);
    res.status(500).json({ success: false, message: err.message });
  }
};

// GET /api/bank-details/:city  — get bank details for a specific city
exports.getBankDetailsByCity = async (req, res) => {
  try {
    const { city } = req.params;
    const record = await BankDetail.findOne({ city: { $regex: new RegExp(`^${city}$`, "i") } }).lean();
    if (!record) {
      return res.status(404).json({ success: false, message: `Bank details for city '${city}' not found.` });
    }
    res.json({ success: true, bankDetail: record });
  } catch (err) {
    console.error("[bankDetails] get by city:", err);
    res.status(500).json({ success: false, message: err.message });
  }
};

// POST /api/bank-details  — upsert bank details for a city
exports.upsertBankDetails = async (req, res) => {
  try {
    const {
      city,
      bankAccountName,
      bankAccountNo,
      bankIfsc,
      bankName,
      regCin,
      regPan,
      regGstn,
      regStateCode,
      regHsnSac
    } = req.body;

    if (!city) {
      return res.status(400).json({ success: false, message: "City is required." });
    }

    const updated = await BankDetail.findOneAndUpdate(
      { city: { $regex: new RegExp(`^${city}$`, "i") } },
      {
        city,
        bankAccountName,
        bankAccountNo,
        bankIfsc: bankIfsc ? bankIfsc.toUpperCase() : undefined,
        bankName,
        regCin: regCin ? regCin.toUpperCase() : undefined,
        regPan: regPan ? regPan.toUpperCase() : undefined,
        regGstn: regGstn ? regGstn.toUpperCase() : undefined,
        regStateCode,
        regHsnSac
      },
      { new: true, upsert: true }
    );

    res.json({ success: true, bankDetail: updated });
  } catch (err) {
    console.error("[bankDetails] upsert:", err);
    res.status(500).json({ success: false, message: err.message });
  }
};
