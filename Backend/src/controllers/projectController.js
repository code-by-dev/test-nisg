const Project = require("../models/Project");
const User = require("../models/User");

async function createProject(req, res) {
  try {
    const {
      projectName, projectCode, probationPeriod, duration,
      designation, jobResponsibilities, projectCompletionDate,
      employeeContractLastDate, location, departmentName, leaveType,
      description, projectManager, startDate, endDate, budget, status, adminId,
      clientName, hrSpoc, accountManager
    } = req.body;

    // Check if project code already exists
    if (projectCode) {
      const existingProject = await Project.findOne({ projectCode });
      if (existingProject) {
        return res.status(400).json({
          success: false,
          message: "Project code already exists"
        });
      }
    }

    const doc = new Project({
      projectName,
      projectCode,
      probationPeriod,
      duration,
      designation,
      jobResponsibilities,
      projectCompletionDate,
      employeeContractLastDate,
      location,
      departmentName,
      leaveType,
      description,
      projectManager,
      startDate,
      endDate,
      budget: budget || 0,
      status: status || "Active",
      createdBy: adminId || null,
      clientName,
      hrSpoc,
      accountManager
    });

    await doc.save();
    res.json({ success: true, id: doc._id, data: doc, message: "Project created successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Error creating project", error: err.message });
  }
}

async function listProjects(req, res) {
  const { q } = req.query;
  const query = {};
  if (q) {
    query.$or = [{ projectName: new RegExp(String(q), "i") }, { projectCode: new RegExp(String(q), "i") }];
  }
  const items = await Project.find(query).sort({ createdAt: -1 }).limit(200);
  res.json({ success: true, items });
}

async function getProjectById(req, res) {
  const item = await Project.findById(req.params.id);
  if (!item) return res.status(404).json({ success: false, message: "Not found" });
  res.json({ success: true, item });
}

async function updateProject(req, res) {
  try {
    const { adminId } = req.body;
    const { id } = req.params;

    // Validate admin
    if (adminId) {
      const admin = await User.findById(adminId);
      if (!admin || !admin.isSuperUser) {
        return res.status(403).json({
          success: false,
          message: "Only admin can update projects"
        });
      }
    }

    const updatedProject = await Project.findByIdAndUpdate(
      id,
      req.body,
      { new: true }
    );

    if (!updatedProject) {
      return res.status(404).json({
        success: false,
        message: "Project not found"
      });
    }

    res.json({ success: true, data: updatedProject, message: "Project updated successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Error updating project", error: err.message });
  }
}

async function deleteProject(req, res) {
  try {
    const { adminId } = req.body;
    const { id } = req.params;

    // Validate admin
    const admin = await User.findById(adminId);
    if (!admin || !admin.isSuperUser) {
      return res.status(403).json({
        success: false,
        message: "Only admin can delete projects"
      });
    }

    const deletedProject = await Project.findByIdAndDelete(id);

    if (!deletedProject) {
      return res.status(404).json({
        success: false,
        message: "Project not found"
      });
    }

    res.json({ success: true, message: "Project deleted successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Error deleting project", error: err.message });
  }
}

async function getAdminProjects(req, res) {
  try {
    const { adminId } = req.body;

    // Validate admin
    if (adminId) {
      const admin = await User.findById(adminId);
      if (!admin || !admin.isSuperUser) {
        return res.status(403).json({
          success: false,
          message: "Only admin can view projects"
        });
      }
    }

    const projects = await Project.find({}).sort({ createdAt: -1 });
    res.json({ success: true, projects });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Error fetching projects", error: err.message });
  }
}

async function getDesignationsByProjectCode(req, res) {
  try {
    const { projectCode } = req.params;
    const project = await Project.findOne({ projectCode });

    if (!project) {
      // Return empty list so frontend can show "No designations"
      return res.json({ success: true, designations: [] });
    }

    let designations = project.designation || [];

    // Support both string and array storage (legacy vs array)
    if (typeof designations === 'string') {
      designations = designations
        .split(/[,\n]/)
        .map((d) => d.trim())
        .filter(Boolean);
    }

    if (!Array.isArray(designations)) {
      designations = [];
    }

    res.json({ success: true, designations });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Error fetching designations", error: err.message });
  }
}

module.exports = { createProject, listProjects, getProjectById, updateProject, deleteProject, getAdminProjects, getDesignationsByProjectCode };

