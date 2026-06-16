const express = require("express");

const { createProject, listProjects, getProjectById, updateProject, deleteProject, getAdminProjects, getDesignationsByProjectCode } = require("../controllers/projectController");
const { protect } = require("../middleware/auth");
const Project = require("../models/Project");

const router = express.Router();

router.post("/", createProject);
router.get("/", listProjects);
router.get("/:id", getProjectById);
router.put("/:id", updateProject);
router.delete("/:id", deleteProject);
router.post("/admin/list", getAdminProjects);
router.get("/designations/:projectCode", getDesignationsByProjectCode);

// Save posted job link back into the project's jobPostLink map
router.patch('/:id/job-link', protect, async (req, res) => {
  try {
    const { designation, url } = req.body;
    const project = await Project.findById(req.params.id);
    if (!project) return res.json({ success: false, message: 'Project not found' });

    // jobPostLink stored as JSON string: { "Designation Name": "/public/apply?token=xxx" }
    let linksMap = {};
    try { linksMap = JSON.parse(project.jobPostLink || '{}'); } catch(e) {}
    linksMap[designation] = url;
    project.jobPostLink = JSON.stringify(linksMap);
    await project.save();

    res.json({ success: true });
  } catch(err) {
    res.json({ success: false, message: err.message });
  }
});

module.exports = router;

