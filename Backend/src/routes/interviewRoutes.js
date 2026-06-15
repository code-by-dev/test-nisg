const express = require("express");

const { createInterview, listInterviews, updateCandidateStatus, updateCandidateStatusById, getInterviewActionPage, updateInterview, deleteInterview } = require("../controllers/interviewController");

const router = express.Router();

router.post("/", createInterview);
router.get("/", listInterviews);
router.put("/:id", updateInterview);
router.delete("/:id", deleteInterview);

// Candidate Action Routes
router.get("/:id/action-page", getInterviewActionPage);
router.patch("/:id/candidates/:email/status", updateCandidateStatus);

module.exports = router;