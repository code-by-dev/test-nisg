const express = require("express");

const { createOffer, listOffers, getOfferById, deleteOffer, updateOfferStatus, getOfferActionPage } = require("../controllers/offerController");

const router = express.Router();

router.post("/", createOffer);
router.get("/", listOffers);
router.get("/:id", getOfferById);
router.delete("/:id", deleteOffer);

// Candidate Action Routes
router.get("/:id/action-page", getOfferActionPage);
router.patch("/:id/status", updateOfferStatus);

module.exports = router;

