
    // Constants are inherited from form.js
    let editIndex = null;
    let allInterviews = [];
    let projectsLoaded = false;

    // Current drill-down state
    let currentProject = null;   // { projectName, projectCode }
    let currentDate = null;      // "YYYY-MM-DD"

    function getAuthHeaders() {
      const token = localStorage.getItem("token");
      return {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      };
    }

    /* ================= LOAD ================= */
    async function loadInterviews() {
      try {
        const res = await fetch(`${API_BASE}/interviews`, {
          headers: getAuthHeaders()
        });
 
        const data = await res.json();
        if (data.success) {
          allInterviews = [];
          data.items.forEach(interview => {
            interview.candidates.forEach(candidate => {
              allInterviews.push({
                _id: interview._id,
                project: interview.projectName,
                projectCode: interview.projectCode,
                designation: interview.designation || "",
                department: interview.department,
                venue: interview.venue,
                date: interview.date,
                reportingTime: candidate.reportingTime || interview.reportingTime,
                name: candidate.name,
                email: candidate.email,
                mobileNumber: interview.mobileNumber,
                candidateId: candidate._id,
                status: candidate.status || "Pending",
                interviewMode: candidate.interviewMode || "",
                hrSpoc: interview.hrSpoc || "",
                aboutProject: interview.aboutProject || ""
              });


            });
          });
          renderCurrentView();
        }
      } catch (err) {
        console.error("Error loading interviews:", err);
      }
    }

    async function fetchProjects() {
      try {
        const res = await fetch(`${API_BASE}/onboarding/get-projects`, {
          headers: getAuthHeaders()
        });
        const data = await res.json();
        if (data.success) {
          const select = document.getElementById("projectName");
          // Keep the first "Select Project" option
          select.innerHTML = '<option value="">Select Project</option>';
          data.projects.forEach(p => {
            const opt = document.createElement("option");
            opt.value = p;
            opt.textContent = p;
            select.appendChild(opt);
          });
          projectsLoaded = true;
        }
      } catch (err) {
        console.error("Error fetching projects:", err);
      }
    }

    async function fetchDesignations(selectedDesignation = "") {
      const projectName = document.getElementById("projectName").value;
      const designationSelect = document.getElementById("designation");
      designationSelect.innerHTML = '<option value="">Select Designation</option>';
      
      if (!projectName) return;

      try {
        const res = await fetch(`${API_BASE}/onboarding/get-designations?projectName=${encodeURIComponent(projectName)}`, {
          headers: getAuthHeaders()
        });
        const data = await res.json();
        if (data.success) {
          data.designations.forEach(d => {
            const opt = document.createElement("option");
            opt.value = d;
            opt.textContent = d;
            designationSelect.appendChild(opt);
          });
          if (selectedDesignation) {
            designationSelect.value = selectedDesignation;
          }
        }
      } catch (err) {
        console.error("Error fetching designations:", err);
      }
    }

    /* ================= NAVIGATION ================= */
    function navigateTo(level, projectInfo, date) {
      if (level === 'projects') {
        currentProject = null;
        currentDate = null;
      } else if (level === 'dates') {
        currentProject = projectInfo;
        currentDate = null;
      } else if (level === 'candidates') {
        currentProject = projectInfo || currentProject;
        currentDate = date;
      }
      renderCurrentView();
    }

    function renderCurrentView() {
      document.getElementById('viewProjects').style.display = 'none';
      document.getElementById('viewDates').style.display = 'none';
      document.getElementById('viewCandidates').style.display = 'none';

      if (!currentProject) {
        renderProjectCards();
        document.getElementById('viewProjects').style.display = 'block';
      } else if (!currentDate) {
        renderDateCards();
        document.getElementById('viewDates').style.display = 'block';
      } else {
        renderCandidatesTable();
        document.getElementById('viewCandidates').style.display = 'block';
      }
      updateBreadcrumb();
    }

    /* ================= BREADCRUMB ================= */
    function updateBreadcrumb() {
      const bc = document.getElementById('breadcrumb');
      let html = '';

      if (!currentProject) {
        // Top level
        html = `<a href="offerletter.html">&larr; Back</a>
                <span class="sep">|</span>
                <span class="current">All Projects</span>`;
      } else if (!currentDate) {
        // Date level
        html = `<a onclick="navigateTo('projects')">All Projects</a>
                <span class="sep">&rsaquo;</span>
                <span class="current">${currentProject.projectName}</span>`;
      } else {
        // Candidates level
        html = `<a onclick="navigateTo('projects')">All Projects</a>
                <span class="sep">&rsaquo;</span>
                <a onclick="navigateTo('dates', currentProject)">${currentProject.projectName}</a>
                <span class="sep">&rsaquo;</span>
                <span class="current">${formatDateDisplay(currentDate)}</span>`;
      }
      bc.innerHTML = html;
    }

    function formatDateDisplay(dateStr) {
      if (!dateStr) return '-';
      try {
        const d = new Date(dateStr + 'T00:00:00');
        return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
      } catch (e) { return dateStr; }
    }

    /* ================= VIEW 1: PROJECT CARDS ================= */
    function renderProjectCards() {
      const container = document.getElementById('viewProjects');
      // Group by projectCode
      const projectMap = {};
      allInterviews.forEach(i => {
        const key = i.projectCode || i.project;
        if (!projectMap[key]) {
          projectMap[key] = {
            projectName: i.project,
            projectCode: i.projectCode,
            department: i.department,
            count: 0,
            dates: new Set()
          };
        }
        projectMap[key].count++;
        if (i.date) projectMap[key].dates.add(i.date);
      });

      const projects = Object.values(projectMap);
      if (projects.length === 0) {
        container.innerHTML = `<div class="empty-state">
          <div class="icon">&#x1F4CB;</div>
          <p>No interview invites found.</p>
        </div>`;
        return;
      }

      let html = '<div class="cards-grid">';
      projects.forEach(p => {
        html += `
          <div class="drill-card" onclick="navigateTo('dates', { projectName: '${p.projectName.replace(/'/g, "\\'")}', projectCode: '${(p.projectCode || '').replace(/'/g, "\\'")}' })">
            <h3>${p.projectName}</h3>
            <span class="card-code">${p.projectCode || 'N/A'}</span>
            <div class="card-meta">
              <span>&#x1F4C1; ${p.department || 'NISG Project'}</span>
              <span>&#x1F465; ${p.count} candidate${p.count !== 1 ? 's' : ''}</span>
              <span>&#x1F4C5; ${p.dates.size} date${p.dates.size !== 1 ? 's' : ''}</span>
            </div>
            <span class="card-arrow">&rsaquo;</span>
          </div>
        `;
      });
      html += '</div>';
      container.innerHTML = html;
    }

    /* ================= VIEW 2: DATE CARDS ================= */
    function renderDateCards() {
      const container = document.getElementById('viewDates');
      // Filter interviews for this project
      const currentKey = currentProject.projectCode || currentProject.projectName;
      const filtered = allInterviews.filter(i => {
        const key = i.projectCode || i.project;
        return key === currentKey;
      });

      // Group by date
      const dateMap = {};
      filtered.forEach(i => {
        const d = i.date || 'Unknown';
        if (!dateMap[d]) {
          dateMap[d] = { date: d, candidates: 0, statuses: { Pending: 0, Accepted: 0, Declined: 0 } };
        }
        dateMap[d].candidates++;
        const st = i.status || 'Pending';
        if (dateMap[d].statuses[st] !== undefined) dateMap[d].statuses[st]++;
      });

      // Sort dates
      const dates = Object.values(dateMap).sort((a, b) => {
        if (a.date === 'Unknown') return 1;
        if (b.date === 'Unknown') return -1;
        return new Date(a.date) - new Date(b.date);
      });

      if (dates.length === 0) {
        container.innerHTML = `<div class="empty-state">
          <div class="icon">&#x1F4C5;</div>
          <p>No interview dates found for this project.</p>
        </div>`;
        return;
      }

      let html = '<div class="cards-grid">';
      dates.forEach(d => {
        const accepted = d.statuses.Accepted;
        const declined = d.statuses.Declined;
        const pending = d.statuses.Pending;
        html += `
          <div class="drill-card date-card" onclick="navigateTo('candidates', null, '${d.date}')">
            <h3>&#x1F4C5; ${formatDateDisplay(d.date)}</h3>
            <div class="card-meta" style="margin-top:10px;">
              <span>&#x1F465; ${d.candidates} candidate${d.candidates !== 1 ? 's' : ''}</span>
            </div>
            <div class="card-meta" style="margin-top:6px;">
              ${pending ? `<span style="color:#856404;">&#x23F3; ${pending} Pending</span>` : ''}
              ${accepted ? `<span style="color:#28a745;">&#x2705; ${accepted} Accepted</span>` : ''}
              ${declined ? `<span style="color:#dc3545;">&#x274C; ${declined} Declined</span>` : ''}
            </div>
            <span class="card-arrow">&rsaquo;</span>
          </div>
        `;
      });
      html += '</div>';
      container.innerHTML = html;
    }

    /* ================= VIEW 3: CANDIDATES TABLE ================= */
    function renderCandidatesTable() {
      const currentKey = currentProject.projectCode || currentProject.projectName;
      const filtered = allInterviews.filter(i => {
        const key = i.projectCode || i.project;
        return key === currentKey && i.date === currentDate;
      });
      updateInterviewTable(filtered);
    }

    /* ================= TABLE ================= */
    function updateInterviewTable(data) {
      const tbody = document.querySelector("#interviewTable tbody");
      tbody.innerHTML = "";

      if (data.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;color:#888;">No candidates found.</td></tr>`;
        return;
      }

      data.forEach((i) => {
        let statusColor = "black";
        if (i.status === "Accepted") statusColor = "green";
        if (i.status === "Declined") statusColor = "red";

        // Find the original allInterviews index for action handling
        const origIdx = allInterviews.findIndex(a =>
          a._id === i._id && a.candidateId === i.candidateId
        );

        tbody.innerHTML += `
      <tr>
        <td>${i.department}</td>
        <td>${i.reportingTime}</td>
        <td>${i.name}</td>
        <td>${i.email}</td>
        <td>${i.venue}</td>
        <td>
          <div style="display: flex; flex-direction: column; gap: 4px;">
            <select onchange="handleAction(this.value, ${origIdx})" style="padding: 4px; font-size: 12px; border-radius: 4px; border: 1px solid #ccc;">
              <option value="">Actions</option>
              <option value="update">Update</option>
              <option value="delete">Delete</option>
            </select>
            ${(() => {
              const currentUserEmail = localStorage.getItem("email") || "";
              const spocs = (i.hrSpoc || "").split(",").map(s => s.trim().toLowerCase());
              const canSend = !i.hrSpoc || spocs.includes(currentUserEmail.toLowerCase());
              return canSend ? 
                `<button onclick="handleAction('send', ${origIdx})" style="padding: 4px 8px; font-size: 11px; cursor: pointer; background: #006db7; color: #fff; border: none; border-radius: 4px;">📧 Send Email</button>` : 
                `<span style="color:#aaa;font-size:11px; text-align: center; border: 1px dashed #ddd; border-radius: 4px; padding: 2px;">No access</span>`;
            })()}
          </div>
        </td>

        <td style="color: ${statusColor}; font-weight: bold;">${i.status}</td>
      </tr>
    `;
      });
    }

    /* ================= ACTION ================= */
    async function handleAction(action, currIndex) {
      const item = allInterviews[currIndex];
      if (!item) return;

      if (action === "delete") {
        if (confirm("Are you sure you want to delete this entire interview record group?")) {
          await fetch(`${API_BASE}/interviews/${item._id}`, {
            method: "DELETE",
            headers: getAuthHeaders()
          });
          loadInterviews();
        }
      }

      if (action === "update") {
        openInterviewForm(item, currIndex);
      }

      if (action === "send") {
        sendEmail(item);
      }
    }

    /* ================= MODAL ================= */
    async function openInterviewForm(data = null, index = null) {
      document.getElementById("interviewModal").style.display = "block";
      document.getElementById("candidateContainer").innerHTML = "";

      if (!projectsLoaded) {
        await fetchProjects();
      }

      editIndex = index;

      if (data) {
        document.getElementById("projectName").value = data.project;
        await fetchDesignations(data.designation);
        document.getElementById("interviewProjectCode").value = data.projectCode;
        document.getElementById("department").value = data.department;
        document.getElementById("venue").value = data.venue;
        document.getElementById("interviewDate").value = data.date;
        document.getElementById("reportingTime").value = data.reportingTime;
        document.getElementById("mobileNumber").value = data.mobileNumber || "";
        document.getElementById("aboutProject").value = data.aboutProject || "";


        addCandidate(data.name, data.email, data.interviewMode, data.reportingTime);
      } else {
        document.getElementById("interviewForm").reset();
        document.getElementById("designation").innerHTML = '<option value="">Select Designation</option>';
        document.getElementById("aboutProject").value = "";
        addCandidate();

      }
    }

    function closeInterviewForm() {
      document.getElementById("interviewModal").style.display = "none";
      // Restore project code field visibility
      const codeInput = document.getElementById("interviewProjectCode");
      if (codeInput) {
        codeInput.style.display = "";
        const codeLabel = codeInput.previousElementSibling;
        if (codeLabel && codeLabel.tagName === "LABEL") {
          codeLabel.style.display = "";
        }
      }
    }


    /* ================= CANDIDATE ================= */
    function addCandidate(name = "", email = "", mode = "", time = "", designation = "") {
      const div = document.createElement("div");
      div.className = "candidate-box";
      div.style.padding = "15px";
      div.style.border = "1px solid #ddd";
      div.style.borderRadius = "8px";
      div.style.marginBottom = "15px";
      div.style.background = "#fff";

      div.innerHTML = `
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 10px;">
          <div>
            <label style="font-size: 12px; font-weight: bold;">Name</label>
            <input type="text" class="candidate-name" placeholder="Name" value="${name}" style="width: 100%;">
          </div>
          <div>
            <label style="font-size: 12px; font-weight: bold;">Email</label>
            <input type="email" class="candidate-email" placeholder="Email" value="${email}" style="width: 100%;">
          </div>
        </div>
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 10px;">
          <div>
            <label style="font-size: 12px; font-weight: bold;">Designation</label>
            <select class="designation-select" style="width: 100%; padding: 10px; border-radius: 6px; border: 1px solid #ccc;">
              <option value="">Select Designation</option>
              ${designation ? `<option value="${designation}" selected>${designation}</option>` : ""}
            </select>
          </div>
          <div>
            <label style="font-size: 12px; font-weight: bold;">Interview Mode</label>
            <select class="candidate-mode" style="width: 100%; padding: 10px; border-radius: 6px; border: 1px solid #ccc;">
              <option value="">Select Mode</option>
              <option value="Virtual" ${mode === "Virtual" ? "selected" : ""}>Virtual</option>
              <option value="Physical" ${mode === "Physical" ? "selected" : ""}>Physical</option>
              <option value="Telephonic" ${mode === "Telephonic" ? "selected" : ""}>Telephonic</option>
            </select>
          </div>
        </div>
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 10px;">
          <div>
            <label style="font-size: 12px; font-weight: bold;">Reporting Time</label>
            <input type="time" class="candidate-time" value="${time}" style="width: 100%;">
          </div>
        </div>
        <div style="display: flex; gap: 10px; margin-top: 5px; background: #f9f9f9; padding: 10px; border-radius: 6px; border: 1px dashed #ccc;">
          <div style="flex: 1;">
            <label style="font-size: 11px; color: #666; display: block; margin-bottom: 2px;">Edu Qualification Required</label>
            <input type="text" class="edu-qual-display" readonly style="background:transparent; border:none; font-size: 12px; width: 100%; font-weight: 600; color: #333;" placeholder="N/A">
          </div>
          <div style="flex: 1;">
            <label style="font-size: 11px; color: #666; display: block; margin-bottom: 2px;">Relevant Exp Required</label>
            <input type="text" class="rel-exp-display" readonly style="background:transparent; border:none; font-size: 12px; width: 100%; font-weight: 600; color: #333;" placeholder="N/A">
          </div>
        </div>
        <button type="button" onclick="this.parentElement.remove()" style="margin-top: 10px; padding: 5px 10px; font-size: 11px; color: #d9534f; border: 1px solid #d9534f; background: transparent; border-radius: 4px; cursor: pointer;">Remove Candidate</button>
      `;
      document.getElementById("candidateContainer").appendChild(div);

      const select = div.querySelector('.designation-select');
      if (select) {
        select.addEventListener('change', function() {
          const req = (window._designationRequirements || {})[this.value] || {};
          const eduEl = div.querySelector('.edu-qual-display');
          const expEl = div.querySelector('.rel-exp-display');
          if (eduEl) eduEl.value = req.educationQual || "";
          if (expEl) expEl.value = req.relevantExp || "";
        });

        // Populate designations if available
        if (window._interviewDesignations && window._interviewDesignations.length) {
          const currentVal = select.value;
          select.innerHTML = '<option value="">Select Designation</option>';
          window._interviewDesignations.forEach(d => {
            const opt = document.createElement('option');
            opt.value = d;
            opt.textContent = d;
            if (d === currentVal) opt.selected = true;
            select.appendChild(opt);
          });
          select.dispatchEvent(new Event('change'));
        }
      }
    }


    /* ================= SAVE ================= */
    document.getElementById("interviewForm").addEventListener("submit", async function (e) {
      e.preventDefault();

      const projectName = document.getElementById("projectName").value;
      const designation = document.getElementById("designation").value;
      const projectCode = document.getElementById("interviewProjectCode").value;
      const department = document.getElementById("department").value;
      const venue = document.getElementById("venue").value;
      const date = document.getElementById("interviewDate").value;
      const reportingTime = document.getElementById("reportingTime").value || "09:00";
      const mobileNumber = document.getElementById("mobileNumber").value;

      const candidates = [];
      const candidateNames = document.querySelectorAll(".candidate-name");
      const candidateEmails = document.querySelectorAll(".candidate-email");
      const candidateModes = document.querySelectorAll(".candidate-mode");
      const candidateTimes = document.querySelectorAll(".candidate-time");

      for (let i = 0; i < candidateNames.length; i++) {
        candidates.push({
          name: candidateNames[i].value,
          email: candidateEmails[i].value,
          interviewMode: candidateModes[i] ? candidateModes[i].value : "",
          reportingTime: candidateTimes[i] && candidateTimes[i].value ? candidateTimes[i].value : reportingTime,
          status: editIndex !== null ? allInterviews[editIndex].status : "Pending"
        });
      }

      const payload = {
        projectName, projectCode, designation, department, venue,
        date, reportingTime, mobileNumber, candidates,
        hrSpoc: window._selectedInterviewProject?.hrSpoc || "",
        aboutProject: document.getElementById("aboutProject")?.value || ""
      };



      if (editIndex !== null) {
        const item = allInterviews[editIndex];
        await fetch(`${API_BASE}/interviews/${item._id}`, {
          method: "PUT",
          headers: getAuthHeaders(),
          body: JSON.stringify(payload)
        });
      } else {
        await fetch(`${API_BASE}/interviews`, {
          method: "POST",
          headers: getAuthHeaders(),
          body: JSON.stringify(payload)
        });
      }

      closeInterviewForm();
      loadInterviews();
    });

    /* ================= EMAIL TEMPLATE ================= */
    function generateEmailTemplate(data, project = {}) {
      const clientName = project.clientName || data.project || 'our client';
      const eduQual = project.educationalQualificationRequired || 'N/A';
      const relExp = project.relevantExperienceRequired || 'N/A';
      const jobResp = project.jobResponsibilities || 'N/A';

      return `
<html>
<head></head>
<body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
  <p>Dear ${data.name || 'Candidate'},</p>

  <p>We are pleased to inform you that you have been shortlisted for the next round of the selection process. The next round will be a face-to-face interview with ${clientName}.</p>

  <p><strong>Interview Details:</strong><br>
  <strong>Job Designation:</strong> ${data.designation || 'N/A'}<br>
  <strong>Date:</strong> ${data.date || 'N/A'}<br>
  <strong>Reporting Time:</strong> ${data.reportingTime || 'N/A'}<br>
  <strong>Venue:</strong> ${data.venue || 'N/A'}<br>
  <strong>About Project:</strong> ${data.aboutProject || 'N/A'}</p>

  <p>Kindly find below the Job Description for the position of <strong>${data.designation || 'N/A'}</strong> at <strong>${data.project || 'our client'}</strong>:</p>

  <table style="width: 100%; border-collapse: collapse; margin: 20px 0; font-size: 14px; text-align: left;">
    <thead>
      <tr style="background-color: #ccc; border: 1px solid #000;">
        <th style="padding: 10px; border: 1px solid #000;">S. No.</th>
        <th style="padding: 10px; border: 1px solid #000;">Role</th>
        <th style="padding: 10px; border: 1px solid #000;">Educational Qualification</th>
        <th style="padding: 10px; border: 1px solid #000;">Relevant Experience</th>
        <th style="padding: 10px; border: 1px solid #000;">Indicative Job Responsibilities</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td style="padding: 10px; border: 1px solid #000;">1.</td>
        <td style="padding: 10px; border: 1px solid #000;">${data.designation || 'N/A'}</td>
        <td style="padding: 10px; border: 1px solid #000; white-space: pre-wrap;">${eduQual}</td>
        <td style="padding: 10px; border: 1px solid #000; white-space: pre-wrap;">${relExp}</td>
        <td style="padding: 10px; border: 1px solid #000; white-space: pre-wrap;">${jobResp}</td>
      </tr>
    </tbody>
  </table>

  <p>We request you to kindly confirm your availability for the interview.</p>

  <p style="margin: 20px 0;">
    <b><a href="${API_BASE}/interviews/${data._id}/action-page?email=${data.email}" style="color: white; background-color: #006db7; padding: 12px 20px; text-decoration: none; border-radius: 5px; font-weight: bold; display: inline-block;">Click Here to Respond (Accept / Decline)</a></b>
  </p>

  <p style="margin-top: 30px; margin-bottom: 5px;">Thanks & Regards,</p>
  <p style="margin-top: 0;"><strong>${data.mobileNumber || ''}</strong></p>
</body>
</html>
`;
    }

    /* ================= SEND EMAIL ================= */
    async function sendEmail(data) {
      let projectData = {};
      try {
        const storedProjects = JSON.parse(localStorage.getItem("projects") || "[]");
        projectData = storedProjects.find(p => (p.projectCode === data.projectCode && p.designation === data.designation) || p.projectCode === data.projectCode) 
                   || storedProjects.find(p => (p.projectName === data.project && p.designation === data.designation) || p.projectName === data.project) || {};
      } catch (e) {
        console.warn("Failed to load project data from localStorage", e);
      }

      const subject = "Interview Invitation - NISG";
      const body = generateEmailTemplate(data, projectData);

      const fromEmail = localStorage.getItem("email") || "";
      const hrName = localStorage.getItem("employeeName") || "HR Admin";
      const token = localStorage.getItem("token");

      if (!token) {
        alert("Please log in to send emails.");
        return;
      }

      try {
        const res = await fetch(`${API_BASE}/email/send-email`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${token}`
          },
          body: JSON.stringify({
            to: data.email,
            subject,
            body,
            fromEmail,
            hrName
          })
        });

        const result = await res.json();

        if (result.success) {
          alert("Email sent! The candidate will see an Accept/Decline link.");
        } else if (result.code === "EMAIL_NOT_CONNECTED") {
          alert("⚠️ Your email is not connected.\n\nPlease go to Profile → Email Account and connect your Gmail or Outlook to send emails.");
        } else {
          alert("Failed to send email: " + (result.message || "Unknown error"));
        }
      } catch (err) {
        console.error(err);
        alert("Error sending email");
      }
    }

    window.onload = function () {
      const name = localStorage.getItem('employeeName') || 'Admin';
      const el = document.querySelector('.admin-name');
      if (el) el.textContent = name;

      const employeeType = localStorage.getItem("employeeType") || "";
      const hrMenu = document.getElementById("createHrUserMenu");
      if (hrMenu) {
        if (employeeType === "HR Admin" || employeeType === "HR User" || employeeType === "HR") {
          hrMenu.style.display = "block";
        } else {
          hrMenu.style.display = "none";
        }
      }

      loadInterviews();
    };

    function applyFilters() {
      const searchText = document.getElementById("searchProject").value.toLowerCase();
      const statusValue = document.getElementById("statusFilter").value;

      const filtered = allInterviews.filter(i => {
        // Must match current project + date
        const key = i.projectCode || i.project;
        const currentKey = currentProject.projectCode || currentProject.projectName;
        const matchProject = key === currentKey;
        const matchDate = i.date === currentDate;

        const matchesSearch =
          i.project.toLowerCase().includes(searchText) ||
          i.projectCode.toLowerCase().includes(searchText) ||
          i.name.toLowerCase().includes(searchText) ||
          i.email.toLowerCase().includes(searchText);

        const matchesStatus = (statusValue === "all") ? true : (i.status === statusValue);

        return matchProject && matchDate && matchesSearch && matchesStatus;
      });

      updateInterviewTable(filtered);
    }

    function clearFilters() {
      document.getElementById("searchProject").value = "";
      document.getElementById("statusFilter").value = "all";
      applyFilters();
    }

    function logout() {
      localStorage.clear();
      window.location.href = "index.html";
    }
  