const mongoose = require("mongoose");

const JobApplicationSchema = new mongoose.Schema(
  {
    vacancyId: { type: mongoose.Schema.Types.ObjectId, ref: "JobVacancy", required: true },
    projectName: { type: String, trim: true },
    hrSpoc: { type: String, trim: true },
    postedByName: { type: String, trim: true },
    designation: { type: String, trim: true }, // which role candidate applied for

    // Candidate details
    fullName: { type: String, trim: true, required: true },
    email: { type: String, trim: true, lowercase: true, required: true },
    phone: { type: String, trim: true },
    mailingAddress: { type: String, trim: true },
    gender: { type: String, trim: true },
    dob: { type: String, trim: true },
    qualification: { type: String, trim: true },

    // Education
    gradFrom: { type: String, trim: true },
    gradTo: { type: String, trim: true },
    gradBranch: { type: String, trim: true },
    gradGpa: { type: String, trim: true },
    gradUniversity: { type: String, trim: true, default: '' },
    pgFrom: { type: String, trim: true },
    pgTo: { type: String, trim: true },
    pgBranch: { type: String, trim: true },
    pgGpa: { type: String, trim: true },
    pgUniversity: { type: String, trim: true, default: '' },

    // Experience
    experience: { type: String, trim: true },
    currentEmployer: { type: String, trim: true },
    currentDesignation: { type: String, trim: true },
    currentCtc: { type: String, trim: true },
    jobResponsibilities: { type: String, default: '' },
    previousEmployment: [
      {
        employer:        { type: String, default: '' },
        designation:     { type: String, default: '' },
        ctc:             { type: String, default: '' },
        responsibilities:{ type: String, default: '' },
      },
    ],
    preferredLocation: { type: String, trim: true },
    noticePeriod: { type: String, default: '' },

    // Resume
    resumeFileName: { type: String, trim: true },
    resumePath: { type: String, trim: true },

    // Additional Documents
    extraDocuments: [
      {
        fileName: { type: String, trim: true },
        path: { type: String, trim: true },
        title: { type: String, trim: true },
      },
    ],

    portalUserId: { type: String, trim: true, default: "" },
    status: { type: String, enum: ["new", "reviewed", "shortlisted", "hired", "rejected"], default: "new" },
  },
  { timestamps: true }
);

module.exports = mongoose.model("JobApplication", JobApplicationSchema);
