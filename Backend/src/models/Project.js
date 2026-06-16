const mongoose = require("mongoose");

const ProjectSchema = new mongoose.Schema(
  {
    projectCode: { type: String, trim: true, index: true },
    projectName: { type: String, trim: true, index: true },
    clientName: { type: String, trim: true },
    hrSpoc: { type: String, trim: true },
    probationPeriod: { type: String, trim: true },
    duration: { type: Number },
    designation: { type: String, trim: true },
    jobResponsibilities: { type: String, trim: true },
    educationalQualificationRequired: { type: String, trim: true },
    relevantExperienceRequired: { type: String, trim: true },
    designationWorkLocation: { type: String, trim: true },
    projectCompletionDate: { type: String, trim: true },
    employeeContractLastDate: { type: String, trim: true },
    location: { type: String, trim: true },
    departmentName: { type: String, trim: true },
    leaveType: { type: String, trim: true },
    description: { type: String, trim: true },
    projectManager: { type: String, trim: true },
    startDate: { type: String, trim: true },
    endDate: { type: String, trim: true },
    budget: { type: Number, default: 0 },
    status: { type: String, default: "Active" },
    accountManager: { type: String, trim: true },
    jobPostLink: { type: String, trim: true, default: '{}' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" }
  },
  { timestamps: true }
);

module.exports = mongoose.model("Project", ProjectSchema);

