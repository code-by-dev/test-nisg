const Interview = require("../models/Interview");
const Project = require("../models/Project");

async function createInterview(req, res) {
  try {
    const { projectName, projectCode, designation, department, venue, date, reportingTime, mobileNumber, aboutProject, candidates } = req.body;

    const interview = new Interview({
      projectName,
      projectCode,
      designation,
      department,
      venue,
      date,
      reportingTime,
      mobileNumber,
      aboutProject,
      candidates,
      createdBy: req.body.adminId || null
    });

    await interview.save();
    res.json({ success: true, id: interview._id, message: "Interview created successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Error creating interview", error: err.message });
  }
}

async function listInterviews(req, res) {
  try {
    const interviews = await Interview.find({}).sort({ createdAt: -1 });
    res.json({ success: true, items: interviews });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Error fetching interviews", error: err.message });
  }
}

async function updateCandidateStatus(req, res) {
  try {
    const { id } = req.params;
    const { email } = req.params;
    const { status } = req.body;

    if (!["Accepted", "Declined", "Hired"].includes(status)) {
      return res.status(400).json({ success: false, message: "Invalid status" });
    }

    const interview = await Interview.findById(id);
    if (!interview) {
      return res.status(404).json({ success: false, message: "Interview not found" });
    }

    const candidate = interview.candidates.find(
      c => c.email === email || c._id.toString() === email
    );
    if (!candidate) {
      return res.status(404).json({ success: false, message: "Candidate not found in this interview" });
    }

    candidate.status = status;
    await interview.save();

    res.json({ success: true, message: `Status updated to ${status}` });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Error updating status", error: err.message });
  }
}

async function updateCandidateStatusById(req, res) {
  try {
    const { id, candidateId } = req.params;
    const { status } = req.body;

    const interview = await Interview.findById(id);
    if (!interview) {
      return res.status(404).json({ success: false, message: "Interview not found" });
    }

    const candidate = interview.candidates.find(
      c => c._id.toString() === candidateId
    );
    if (!candidate) {
      return res.status(404).json({ success: false, message: "Candidate not found in this interview" });
    }

    candidate.status = status;
    await interview.save();

    return res.json({ success: true, message: "Status updated", status });
  } catch (err) {
    console.error("[PATCH candidate status]", err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

async function getInterviewActionPage(req, res) {
  try {
    const { id } = req.params;
    const { email } = req.query;

    const interview = await Interview.findById(id);
    if (!interview) return res.send("<h1>Interview not found</h1>");

    const candidate = interview.candidates.find(c => c.email === email);
    if (!candidate) return res.send("<h1>Candidate not found</h1>");

    let project = {};
    if (interview.projectCode) {
      project = await Project.findOne({ projectCode: interview.projectCode, designation: interview.designation }) ||
        await Project.findOne({ projectCode: interview.projectCode }) || {};
    } else {
      project = await Project.findOne({ projectName: interview.projectName, designation: interview.designation }) ||
        await Project.findOne({ projectName: interview.projectName }) || {};
    }

    const html = `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <title>Interview Action</title>
      <style>
        body { font-family: Arial, sans-serif; background-color: #f4f7f6; display: flex; justify-content: center; align-items: center; height: 100vh; margin: 0; }
        .card { background: white; padding: 30px; border-radius: 10px; box-shadow: 0 4px 10px rgba(0,0,0,0.1); max-width: 500px; width: 100%; text-align: center; }
        h1 { color: #006db7; font-size: 24px; }
        .details { text-align: left; margin: 20px 0; padding: 15px; border: 1px solid #e1e1e1; border-radius: 8px; background: #fafafa; }
        .details p { margin: 8px 0; font-size: 14px; }
        .details strong { color: #333; }
        .btn { padding: 12px 24px; border: none; border-radius: 5px; font-size: 16px; cursor: pointer; color: white; margin: 10px; transition: 0.3s; }
        .btn-accept { background-color: #28a745; }
        .btn-accept:hover { background-color: #218838; }
        .btn-decline { background-color: #dc3545; }
        .btn-decline:hover { background-color: #c82333; }
        .status-msg { margin-top: 20px; font-weight: bold; font-size: 18px; }
      </style>
    </head>
    <body>
      <div class="card" id="cardContent">
        <h1>Interview Invitation</h1>
        <p>Dear Candidate,</p>
        <p>Greetings from National Institute for Smart Government (NISG). You are requested to appear in the interview as per the following details:-</p>
        
        <div style="text-align: left; margin: 20px 0;">
          <p>
            <b>Job Designation:</b> ${interview.designation || 'N/A'}<br>
            <b>Date of Interview:</b> ${interview.date || 'N/A'}<br>
            <b>Reporting Time:</b> ${candidate.reportingTime || interview.reportingTime || 'N/A'}<br>
            <b>Interview Venue:</b> ${interview.venue || 'N/A'}<br>
            <b>Interview Link (if applicable):</b> ${interview.interviewLink || 'N/A'}
          </p>
        </div>
        
        <table style="width: 100%; border-collapse: collapse; margin: 20px 0; font-size: 14px; text-align: left;">
          <tbody>
            <tr>
              <th style="padding: 10px; border: 1px solid #ddd; background-color: #f2f2f2; width: 35%;">Job Responsibilities</th>
              <td style="padding: 10px; border: 1px solid #ddd; white-space: pre-wrap;">${project.jobResponsibilities || 'N/A'}</td>
            </tr>
            <tr>
              <th style="padding: 10px; border: 1px solid #ddd; background-color: #f2f2f2;">Educational Qualification Required</th>
              <td style="padding: 10px; border: 1px solid #ddd; white-space: pre-wrap;">${project.educationalQualificationRequired || 'N/A'}</td>
            </tr>
            <tr>
              <th style="padding: 10px; border: 1px solid #ddd; background-color: #f2f2f2;">About Project</th>
              <td style="padding: 10px; border: 1px solid #ddd;">${interview.aboutProject || 'N/A'}</td>
            </tr>
          </tbody>
        </table>

        <p>We request you to kindly confirm your availability for the interview.</p>

        <button class="btn btn-accept" onclick="updateStatus('Accepted')">Accept</button>
        <button class="btn btn-decline" onclick="updateStatus('Declined')">Decline</button>

        <p style="margin-top: 30px; margin-bottom: 5px;">Thanks & Regards,</p>
        <p style="margin-top: 0;"><strong>${interview.mobileNumber || ''}</strong></p>
      </div>

      <script>
        async function updateStatus(status) {
          try {
            const res = await fetch('/api/interviews/${id}/candidates/${email}/status', {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ status })
            });
            const data = await res.json();
            if(data.success) {
              document.getElementById('cardContent').innerHTML = \`
                <h1>Thank You!</h1>
                <div class="status-msg" style="color: \${status === 'Accepted' ? '#28a745' : '#dc3545'}">
                  You have successfully \${status.toLowerCase()} the interview.
                </div>
              \`;
            } else {
              alert('Error updating status: ' + data.message);
            }
          } catch(err) {
            alert('Failed to connect to server');
          }
        }
      </script>
    </body>
    </html>
    `;
    res.send(html);
  } catch (err) {
    console.error(err);
    res.status(500).send("Server Error");
  }
}

async function updateInterview(req, res) {
  try {
    const { id } = req.params;
    const { projectName, projectCode, designation, department, venue, date, reportingTime, mobileNumber, aboutProject, candidates } = req.body;

    const interview = await Interview.findByIdAndUpdate(
      id,
      { projectName, projectCode, designation, department, venue, date, reportingTime, mobileNumber, aboutProject, candidates },
      { new: true }
    );

    if (!interview) {
      return res.status(404).json({ success: false, message: "Interview not found" });
    }

    res.json({ success: true, message: "Interview updated successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Error updating interview", error: err.message });
  }
}

async function deleteInterview(req, res) {
  try {
    const { id } = req.params;
    await Interview.findByIdAndDelete(id);
    res.json({ success: true, message: "Interview deleted successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Error deleting interview", error: err.message });
  }
}

module.exports = {
  createInterview,
  listInterviews,
  updateCandidateStatus,
  updateCandidateStatusById,
  getInterviewActionPage,
  updateInterview,
  deleteInterview
};