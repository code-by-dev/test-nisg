const Project = require("../models/Project");
const User = require("../models/User");
const Vacancy = require("../models/JobVacancy");

// ─── Word-count guard (shared) ────────────────────────────────────────────────
function wordCount(str) {
  return str ? str.trim().split(/\s+/).filter(Boolean).length : 0;
}

const TEXT_FIELDS = ['jobResponsibilities', 'educationalQualificationRequired', 'relevantExperienceRequired'];

function checkWordLimits(body) {
  for (const field of TEXT_FIELDS) {
    if (body[field] && wordCount(body[field]) > 2000) {
      return `${field} exceeds 2000 word limit.`;
    }
  }
  return null;
}

async function createProject(req, res) {
  try {
    const {
      projectName, projectCode, probationPeriod, duration,
      designation, jobResponsibilities, educationalQualificationRequired, relevantExperienceRequired, designationWorkLocation, projectCompletionDate,
      employeeContractLastDate, location, departmentName, leaveType,
      description, projectManager, startDate, endDate, budget, status, adminId,
      clientName, hrSpoc, accountManager
    } = req.body;

    // Word-count validation
    const wordErr = checkWordLimits(req.body);
    if (wordErr) return res.status(400).json({ success: false, message: wordErr });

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
      educationalQualificationRequired,
      relevantExperienceRequired,
      designationWorkLocation,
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
  
  const applySpocFilter = req.query.filterBySpoc === 'true';
  if (applySpocFilter) {
    let userId = null;
    let userEmail = null;
    const authHeader = req.headers.authorization || "";
    if (authHeader.startsWith("Bearer ")) {
      const token = authHeader.slice(7);
      try {
        const jwt = require("jsonwebtoken");
        const SECRET_KEY = process.env.JWT_SECRET || "your-secret-key-change-in-production";
        const decoded = jwt.verify(token, SECRET_KEY);
        userId = decoded.userId;
        userEmail = decoded.email;
      } catch (_) {}
    }

    if (userId && userEmail) {
      const escapeRegExp = (string) => string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      query.$and = query.$and || [];
      query.$and.push({
        $or: [
          { createdBy: userId },
          { hrSpoc: { $regex: escapeRegExp(userEmail), $options: "i" } }
        ]
      });
    } else {
      query._id = null; // Enforce auth
    }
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
    const { id } = req.params;

    // Word-count validation
    const wordErr = checkWordLimits(req.body);
    if (wordErr) return res.status(400).json({ success: false, message: wordErr });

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

    // ── Sync updated fields into linked Vacancy documents ──────────────────────
    try {
      let linksMap = {};
      try { linksMap = JSON.parse(updatedProject.jobPostLink || '{}'); } catch(e) {}

      if (Object.keys(linksMap).length === 0) throw new Error('No job links to sync');

      const designations = (updatedProject.designation || '').split('|||').map(s => s.trim()).filter(Boolean);
      const jobResps     = (updatedProject.jobResponsibilities || '').split('|||');
      const eduQuals     = (updatedProject.educationalQualificationRequired || '').split('|||');
      const relExps      = (updatedProject.relevantExperienceRequired || '').split('|||');
      const workLocs     = (updatedProject.designationWorkLocation || '').split('|||');

      // Build a clean map: desigName -> its fields, matched by finding desig name in the raw split
      const rawDesigs = (updatedProject.designation || '').split('|||');

      for (const [desigName, postedUrl] of Object.entries(linksMap)) {
        // Find the index of this designation in the raw (unfiltered) split array
        const idx = rawDesigs.findIndex(d => d.trim() === desigName);
        if (idx === -1) continue; // designation no longer exists in project

        const tokenMatch = postedUrl.match(/token=([^&\s]+)/);
        if (!tokenMatch) continue;
        const uniqueLink = tokenMatch[1];

        const updateFields = {
          projectName:    updatedProject.projectName,
          location:       workLocs[idx]?.trim() || updatedProject.location || '',
          jobDescription: jobResps[idx]?.trim() || '',
          qualifications: eduQuals[idx]?.trim() || '',
          experience:     relExps[idx]?.trim() || '',
        };

        console.log(`[vacancySync] Updating vacancy for "${desigName}" (token: ${uniqueLink})`, updateFields);

        const result = await Vacancy.findOneAndUpdate(
          { uniqueLink },
          updateFields,
          { new: true }
        );

        if (!result) {
          console.warn(`[vacancySync] No vacancy found for token: ${uniqueLink}`);
        } else {
          console.log(`[vacancySync] Updated vacancy: ${result._id}`);
        }
      }
    } catch (syncErr) {
      console.error('[updateProject] vacancy sync error:', syncErr.message);
    }
    // ──────────────────────────────────────────────────────────────────────────

    res.json({ success: true, data: updatedProject, message: "Project updated successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Error updating project", error: err.message });
  }
}

async function deleteProject(req, res) {
  try {
    const { id } = req.params;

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

    let designations = project.designation || "";
    let qualifications = project.educationalQualificationRequired || "";
    let experiences = project.relevantExperienceRequired || "";
    let workLocations = project.designationWorkLocation || "";

    const desigList = typeof designations === 'string' ? designations.split("|||").map(s => s.trim()).filter(Boolean) : [];
    const qualList = typeof qualifications === 'string' ? qualifications.split("|||").map(s => s.trim()) : [];
    const expList = typeof experiences === 'string' ? experiences.split("|||").map(s => s.trim()) : [];
    const workLocList = typeof workLocations === 'string' ? workLocations.split("|||").map(s => s.trim()) : [];

    const designationDetails = desigList.map((name, index) => ({
      name,
      qualification: qualList[index] || "",
      experience: expList[index] || "",
      workLocation: workLocList[index] || ""
    }));

    res.json({ 
      success: true, 
      designations: desigList,
      designationDetails 
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Error fetching designations", error: err.message });
  }
}

module.exports = { createProject, listProjects, getProjectById, updateProject, deleteProject, getAdminProjects, getDesignationsByProjectCode };

