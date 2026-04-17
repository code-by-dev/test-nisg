const express = require("express");

const { createProject, listProjects, getProjectById, updateProject, deleteProject, getAdminProjects, getDesignationsByProjectCode } = require("../controllers/projectController");

const router = express.Router();

router.post("/", createProject);
router.get("/", listProjects);
router.get("/:id", getProjectById);
router.put("/:id", updateProject);
router.delete("/:id", deleteProject);
router.post("/admin/list", getAdminProjects);
router.get("/designations/:projectCode", getDesignationsByProjectCode);

module.exports = router;

