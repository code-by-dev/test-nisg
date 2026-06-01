const express = require("express");
const router = express.Router();
const ctrl = require("../controllers/bankDetailController");

router.get("/", ctrl.getAllBankDetails);
router.get("/:city", ctrl.getBankDetailsByCity);
router.post("/", ctrl.upsertBankDetails);

module.exports = router;
