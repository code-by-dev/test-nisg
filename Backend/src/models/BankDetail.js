const mongoose = require("mongoose");

const BankDetailSchema = new mongoose.Schema(
  {
    city: { type: String, required: true, unique: true, trim: true },
    bankAccountName: { type: String, trim: true },
    bankAccountNo: { type: String, trim: true },
    bankIfsc: { type: String, trim: true, uppercase: true },
    bankName: { type: String, trim: true },
    regCin: { type: String, trim: true, uppercase: true },
    regPan: { type: String, trim: true, uppercase: true },
    regGstn: { type: String, trim: true, uppercase: true },
    regStateCode: { type: String, trim: true },
    regHsnSac: { type: String, trim: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model("BankDetail", BankDetailSchema);
