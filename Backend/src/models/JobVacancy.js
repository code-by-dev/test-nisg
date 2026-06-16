const mongoose = require("mongoose");

const JobVacancySchema = new mongoose.Schema(
  {
    projectName:  { type: String, trim: true, required: true },
    projectCode:  { type: String, trim: true },
    hrSpoc:       { type: String, trim: true }, // HR SPOC name from onboarding
    postedBy:     { type: mongoose.Schema.Types.ObjectId, ref: "User" }, // logged-in user who posted
    postedByName: { type: String, trim: true },
    designations: [{ type: String, trim: true }], // selected designations to post
    jobDescription:   { type: String, trim: true, default: '' },
    qualifications:   { type: String, trim: true, default: '' },
    location:         { type: String, trim: true, default: '' },
    experience:       { type: String, trim: true, default: '' },
    isEnabled:        { type: Boolean, default: true }, // toggle on/off
    uniqueLink:       { type: String, trim: true, unique: true }, // public URL token
    applicationCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

module.exports = mongoose.model("JobVacancy", JobVacancySchema);
