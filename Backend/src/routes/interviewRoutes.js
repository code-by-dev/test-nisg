const express = require("express");
const { protect } = require("../middleware/auth");
const Interview = require("../models/Interview");

const { createInterview, listInterviews, updateCandidateStatus, updateCandidateStatusById, getInterviewActionPage, updateInterview, deleteInterview } = require("../controllers/interviewController");

const router = express.Router();

router.post("/", createInterview);
router.get("/", listInterviews);

router.get('/hired', protect, async (req, res) => {
  try {
    const { projectCode, projectName } = req.query;
    const query = {};
    if (projectCode) query.projectCode = projectCode;
    else if (projectName) query.projectName = projectName;

    const interviews = await Interview.find(query);
    const hired = [];

    interviews.forEach(interview => {
      interview.candidates.forEach(candidate => {
        if (candidate.status === 'Hired') {
          hired.push({
            candidateId: candidate._id,
            interviewId: interview._id,
            name: candidate.name,
            email: candidate.email,
            mobile: candidate.mobile || candidate.mobileNumber || '',
            cityDistrict: candidate.currentLocation || '',
            designation: candidate.designation || interview.designation || '',
            department: interview.department || '',
            projectName: interview.projectName,
            projectCode: interview.projectCode,
          });
        }
      });
    });

    res.json({ success: true, hired });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.put("/:id", updateInterview);
router.delete("/:id", deleteInterview);

// Candidate Action Routes
router.get("/:id/action-page", getInterviewActionPage);
router.patch("/:id/candidates/:email/status", updateCandidateStatus);

module.exports = router;