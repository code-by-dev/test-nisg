const mongoose = require("mongoose");

const CandidateSchema = new mongoose.Schema({
  name: { type: String, required: true },
  designation: { type: String },
  mobile: { type: String },
  email: { type: String, required: true },
  reportingTime: { type: String },
  status: { type: String, default: "Pending" },
  currentLocation: { type: String },
  qualification: { type: String },
  totalExperience: { type: String },
  currCompany: { type: String },
  currDesignation: { type: String },
  annualSalary: { type: String },
  expectedCtc: { type: String },
  noticePeriod: { type: String },
  age: { type: String },
  availability: { type: String },
  interviewMode: { type: String }
});

const InterviewSchema = new mongoose.Schema(
  {
    projectName: { type: String, required: true },
    projectCode: { type: String },
    designation: { type: String },
    department:  { type: String },
    venue:       { type: String },
    interviewLink: { type: String },
    date:        { type: String, required: true },
    reportingTime: { type: String },
    mobileNumber:  { type: String },
    hrSpoc:        { type: String },  // comma-separated emails of allowed SPOCs
    aboutProject:  { type: String },
    candidates:  [CandidateSchema],


    createdBy:   { type: mongoose.Schema.Types.ObjectId, ref: "User" }
  },
  { timestamps: true }
);

module.exports = mongoose.model("Interview", InterviewSchema);