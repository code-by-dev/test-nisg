// Main initialization logic
// Navigation and Modal Functions

// Ensure API origin is set only once and exposed globally
(function () {
  if (typeof window.NISG_API_ORIGIN === 'undefined') {
    const isLocal = ["localhost", "127.0.0.1"].includes(window.location.hostname);
    const computedOrigin = isLocal
      ? `http://${window.location.hostname}:5000`
      : (window.location.hostname === "43.231.249.169" ? "http://43.231.249.169:5000" : "https://saral.nisg.org");
    window.NISG_API_ORIGIN = computedOrigin;
  }

  // Ensure API variables are available
  window.API = window.API || `${window.NISG_API_ORIGIN}/api`;
  window.API_BASE = window.API_BASE || window.API;

  // Prevent duplicate runtime initialization (event listeners, side-effects)
  if (window.__FORM_INIT_DONE) {
    console.log('[form.js] Initialization skipped (already done)');
    return;
  }
  window.__FORM_INIT_DONE = true;
})();

const API_BASE = window.API_BASE;

// Global listener for Project Name changes in Interview Invite form
document.addEventListener("input", function (e) {
  if (e.target && e.target.id === "projectName" && e.target.closest("#interviewModal, #offerSection")) {
    console.log("[Interview] Project Name changed to:", e.target.value);
    if (typeof loadInterviewDesignations === "function") {
      loadInterviewDesignations();
    }

  }
});

// Also listen for a custom event if value is set programmatically (like via autocomplete)
document.addEventListener("projectNameUpdated", function (e) {
  console.log("[Interview] Project Name updated programmatically:", e.detail?.projectName);
  if (typeof loadInterviewDesignations === "function") {
    loadInterviewDesignations();
  }

});


function formatRole(role) {
  if (role === "Vertical Admin") return "Account Manager";
  return role;
}

// Shared auth header helper used by all fetch calls.
function getAuthHeaders(includeContentType) {
  var token = localStorage.getItem("token");
  var activeRole = localStorage.getItem("employeeType") || "";
  var headers = { 
    "Authorization": "Bearer " + token,
    "x-user-role": activeRole
  };
  if (includeContentType !== false) headers["Content-Type"] = "application/json";
  return headers;
}

/**
 * setupRoleSwitcher - Standardizes role/user display across all dashboards.
 */
function setupRoleSwitcher() {
  const employeeName = localStorage.getItem("employeeName") || "User";
  const email = localStorage.getItem("email") || "";
  const employeeType = localStorage.getItem("employeeType") || "";

  const adminNameEl = document.querySelector(".admin-name");
  const adminEmailEl = document.querySelector(".admin-email");
  const displayNameEl = document.getElementById("displayName");
  const displayEmailEl = document.getElementById("displayEmail");

  if (adminNameEl) adminNameEl.textContent = employeeName;
  if (adminEmailEl) adminEmailEl.textContent = email || formatRole(employeeType);
  if (displayNameEl) displayNameEl.textContent = employeeName;
  if (displayEmailEl) displayEmailEl.textContent = email || formatRole(employeeType);
}

/**
 * applySidebarVisibility - Controls visibility of menu items based on the user's role.
 */
function applySidebarVisibility(role) {
  const menuItems = document.querySelectorAll('.sidebar-menu li');
  if (!menuItems.length) return;

  const actor = localStorage.getItem("nisg_actor");
  const isEmployee = (role === 'Employee' || actor === 'employee');

  const roleVisibility = {
    'HR Admin': [true, true, true, true, true, true],
    'HR User': [true, true, true, true, true, true],
    'HR': [true, true, true, true, true, true],
    'Office Admin': [true, true, false, false, false, true],
    'IT Admin': [true, true, false, false, false, true],
    'Employee': [true, false, true, false, false, true],
    'Office User': [true, true, false, false, false, true],
    'Vertical Admin': [true, true, true, true, false, true],
    'Vertical Head': [true, true, true, true, false, true],
    'Project Admin': [true, true, true, true, false, true],
    'System Admin': [true, true, true, true, true, true],
    'Admin': [true, true, true, true, true, true]
  };


  const visibility = roleVisibility[role] || (isEmployee ? roleVisibility['Employee'] : [true, true, true, true, false, true]);

  menuItems.forEach((item, index) => {
    if (index < visibility.length) {
      item.style.display = visibility[index] ? 'block' : 'none';
    }
  });
}

/**
 * toggleRoleDropdown - Toggles the visibility of the role switcher dropdown.
 */
function toggleRoleDropdown() {
  console.log("toggleRoleDropdown called");
  const dropdown = document.getElementById("roleSwitchDropdown");
  if (dropdown) {
    dropdown.classList.toggle("show");
    console.log("Dropdown 'show' class toggled. Currently has:", dropdown.classList.contains("show"));
  } else {
    console.error("roleSwitchDropdown element not found");
  }
}

/**
 * switchRole - Switches the user's active role and redirects them to the appropriate dashboard.
 */
function switchRole(newRole) {
  localStorage.setItem("employeeType", newRole);

  // Close dropdown
  const dropdown = document.getElementById("roleSwitchDropdown");
  if (dropdown) dropdown.classList.remove("show");

  // Update UI manually or redirect
  setupRoleSwitcher();

  // Redirect based on the new role
  if (newRole === "Vertical Admin" || newRole === "Vertical Head") {
    window.location.href = "vertical-admin.html";
  } else if (newRole === "Office Admin" || newRole === "Office User") {
    window.location.href = "office-admin.html";
  } else if (newRole === "IT Admin") {
    window.location.href = "it-admin.html";
  } else if (newRole === "System Admin" || newRole === "Admin") {
    window.location.href = "admin-dashboard.html";
  } else if (newRole === "Accounts") {
    window.location.href = "accounts.html";
  } else if (newRole === "HR Admin" || newRole === "HR User" || newRole === "HR") {
    window.location.href = "/home";
  } else if (newRole === "Project Admin") {
    window.location.href = "project-admin.html";
  } else if (newRole === "Employee") {
    window.location.href = "/home";
  } else if (newRole === "BHR") {
    window.location.href = "bhr.html";
  } else {
    window.location.href = "/home";
  }
}

/* ================= DETAIL VIEWING MODAL (GLOBAL) ================= */
window.viewFieldDetail = function (title, content) {
  if (!content || content === 'N/A') {
    alert("No details available for this field.");
    return;
  }

  // Try to find or create the detail modal
  let modal = document.getElementById("detailViewModal");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "detailViewModal";
    modal.className = "modal";
    modal.style.cssText = "display:none; position:fixed; z-index:9999; inset:0; background:rgba(0,0,0,0.5); align-items:center; justify-content:center;";
    modal.innerHTML = `
      <div class="modal-content" style="background:#fff; border-radius:12px; max-width:600px; width:90%; position:relative; padding:25px; box-shadow:0 10px 40px rgba(0,0,0,0.2); margin: 50px auto; border-top: 5px solid #006db7;">
        <span onclick="closeDetailModal()" style="cursor:pointer; position:absolute; right:20px; top:15px; font-size:28px; font-weight:bold; color:#888;">&times;</span>
        <h2 id="detailModalTitle" style="color:#006db7; margin:0 0 15px; font-size:20px;">Detail</h2>
        <div id="detailModalBody" style="font-size:14px; line-height:1.6; color:#333; max-height:400px; overflow-y:auto; white-space:pre-wrap; padding:15px; background:#f8f9fa; border-radius:8px; border:1px solid #eee;"></div>
        <div style="text-align:right; margin-top:20px;">
          <button onclick="closeDetailModal()" style="padding:10px 25px; background:#006db7; color:#fff; border:none; border-radius:6px; cursor:pointer; font-weight:700;">Close</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
  }

  document.getElementById("detailModalTitle").textContent = title;
  document.getElementById("detailModalBody").innerHTML = content.replace(/\\n/g, '<br>');
  modal.style.display = "flex";
}

window.closeDetailModal = function () {
  const modal = document.getElementById("detailViewModal");
  if (modal) modal.style.display = "none";
}

/**
 * populateRoleSwitcher - Fills the role switcher dropdown with the user's available roles.
 */
function populateRoleSwitcher() {
  console.log("populateRoleSwitcher called");
  const dropdown = document.getElementById("roleSwitchDropdown");
  const currentRoleText = document.getElementById("currentRoleText");
  if (!dropdown) {
    console.warn("roleSwitchDropdown not found, skipping population");
    return;
  }

  const currentRole = localStorage.getItem("employeeType") || "User";
  if (currentRoleText) currentRoleText.textContent = formatRole(currentRole);

  let roles = [];
  try {
    const storedRoles = localStorage.getItem("userRoles");
    console.log("Raw userRoles from localStorage:", storedRoles);
    roles = JSON.parse(storedRoles || "[]");
  } catch (e) {
    console.error("Error parsing userRoles:", e);
    roles = [currentRole];
  }

  // Ensure roles is an array
  if (!Array.isArray(roles)) {
    console.warn("userRoles is not an array, converting:", roles);
    roles = [roles];
  }

  if (roles.length <= 1) {
    console.log("Only 1 role or none found, hiding switcher. Roles:", roles);
    const switcher = document.getElementById("roleSwitcherSidebar");
    if (switcher) switcher.style.display = "none";
    return;
  }

  const switcher = document.getElementById("roleSwitcherSidebar");
  if (switcher) switcher.style.display = "block";

  console.log("Populating dropdown with roles:", roles);
  dropdown.innerHTML = roles.map(role => `
    <div class="role-switch-item ${role === currentRole ? 'active' : ''}" onclick="switchRole('${role}')">
      <span class="dot"></span>
      <span>${formatRole(role)}</span>
    </div>
  `).join('');
}

// Close role dropdown when clicking outside
document.addEventListener("click", function (event) {
  const switcher = document.getElementById("roleSwitcherSidebar");
  const dropdown = document.getElementById("roleSwitchDropdown");
  if (switcher && !switcher.contains(event.target)) {
    if (dropdown) dropdown.classList.remove("show");
  }
});

function openProjectForm() {
  const popup = document.getElementById("projectFormPopup");
  if (popup) {
    popup.style.display = "flex";
    // Notify parent window (if inside an iframe) that a popup opened
    try { if (window.parent && window.parent !== window) window.parent.postMessage({ type: 'offerPopupOpened', popup: 'projectForm' }, '*'); } catch (e) { }
  } else {
    alert("Project Form Popup not found!");
  }
}

function goToProjects() {
  window.location.href = "projects.html";
}

function openOfferForm() {
  const popup = document.getElementById("offerFormPopup");
  if (popup) {
    popup.style.display = "flex";
    try { if (window.parent && window.parent !== window) window.parent.postMessage({ type: 'offerPopupOpened', popup: 'offerForm' }, '*'); } catch (e) { }
  } else {
    alert("Offer Form Popup not found!");
  }
}

function goToOffers() {
  window.location.href = "offers.html";
}

function goToProjectCodes() {
  window.location.href = "ProjectCodes.html";
}

function openInterviewForm() {
  const modal = document.getElementById("interviewModal");
  if (modal) {
    modal.style.display = "block";
    try { if (window.parent && window.parent !== window) window.parent.postMessage({ type: 'offerPopupOpened', popup: 'interview' }, '*'); } catch (e) { }
  } else {
    window.location.href = "interview-form.html";
  }
}

function closeInterviewForm() {
  const modal = document.getElementById("interviewModal");
  if (modal) modal.style.display = "none";
  try { if (window.parent && window.parent !== window) window.parent.postMessage({ type: 'offerPopupClosed', popup: 'interview' }, '*'); } catch (e) { }
}

function goToInterviews() {
  window.location.href = "interviews.html";
}

function closePopup(popupId) {
  const modal = document.getElementById(popupId);
  if (modal) {
    modal.style.display = "none";
  }
  try { if (window.parent && window.parent !== window) window.parent.postMessage({ type: 'offerPopupClosed', popup: popupId }, '*'); } catch (e) { }
  if (popupId === "projectCodePopup") {
    const form = document.getElementById("projectCodeForm");
    if (form) form.reset();
  }
}



/* ================= ACCORDION LOGIC (FIXED) ================= */
document.addEventListener("DOMContentLoaded", () => {
  const sections = document.querySelectorAll(".accordion-section");

  sections.forEach((section) => {
    const header = section.querySelector(".accordion-header");
    const content = section.querySelector(".accordion-content");

    if (header && content) {
      header.addEventListener("click", () => {
        const isActive = section.classList.contains("active");

        // Close all other sections first
        sections.forEach(sec => {
          sec.classList.remove("active");
          const secContent = sec.querySelector(".accordion-content");
          if (secContent) secContent.style.maxHeight = "0px";
        });

        // Toggle the clicked section
        if (!isActive) {
          section.classList.add("active");
          content.style.maxHeight = content.scrollHeight + "px";
        }
      });
    }
  });

// Listen for parent requests to close any open popups (sent when backdrop clicked)
window.addEventListener('message', function (ev) {
  try {
    var data = ev.data || {};
    if (data && data.type === 'parentRequestClosePopup') {
      // Close common popups/modals
      try { closePopup('projectFormPopup'); } catch (e) { }
      try { closePopup('projectCodePopup'); } catch (e) { }
      try { closePopup('offerFormPopup'); } catch (e) { }
      try { closeInterviewForm(); } catch (e) { }
      try { const m = document.getElementById('postToWebsiteModal'); if (m) m.style.display='none'; } catch (e) { }
      try { const c = document.getElementById('postToWebsiteConfirmPopup'); if (c) c.style.display='none'; } catch (e) { }
    }
  } catch (e) { }
});
});

/* ================= ADD / REMOVE ROW LOGIC ================= */
document.addEventListener("DOMContentLoaded", () => {
  const addRowBtn = document.getElementById("addRowBtn");
  const container = document.getElementById("factory-container");

  if (addRowBtn && container) {
    addRowBtn.addEventListener("click", () => {
      const firstRow = document.querySelector(".factory-row");
      if (!firstRow) return;

      const newRow = firstRow.cloneNode(true);

      // Clear textarea
      newRow.querySelectorAll("textarea").forEach((text) => (text.value = ""));

      // Clear inputs
      newRow.querySelectorAll("input").forEach((input) => (input.value = ""));

      container.appendChild(newRow);
      updateAccordionHeight();
    });

    // REMOVE ROW (Event Delegation)
    container.addEventListener("click", function (e) {
      if (e.target.classList.contains("removeRowBtn")) {
        const allRows = document.querySelectorAll(".factory-row");

        if (allRows.length === 1) {
          alert("At least one Manufacturing Unit is required ❗");
          return;
        }

        e.target.closest(".factory-row").remove();
        updateAccordionHeight();
      }
    });
  }
});

let hrUsersList = [];

async function loadHrUsers() {
  try {
    const res = await fetch(`${API_BASE}/auth/hr-emails`, {
      headers: {
        'Authorization': 'Bearer ' + localStorage.getItem('token'),
        'nisg-actor': localStorage.getItem('nisg_actor') || ''
      }
    });
    const data = await res.json();
    if (data.success) hrUsersList = data.users;
  } catch (e) { console.error(e); }
}

function searchHrSpoc(query) {
  const list = document.getElementById('hrSpocSuggestions');
  if (!query || query.length < 2) { list.style.display = 'none'; return; }
  const filtered = hrUsersList.filter(u =>
    u.name.toLowerCase().includes(query.toLowerCase()) ||
    u.email.toLowerCase().includes(query.toLowerCase())
  );
  if (!filtered.length) { list.style.display = 'none'; return; }
  list.innerHTML = filtered.map(u =>
    `<div class="suggestion-item" onclick="selectHrSpoc('${u.email}', '${u.name}')">
      <span class="suggestion-name">${u.name}</span>
      <span class="suggestion-code">${u.email}</span>
    </div>`
  ).join('');
  list.style.display = 'block';
}

function selectHrSpoc(email, name) {
  document.getElementById('hrSpocInput').value = `${name} (${email})`;
  document.getElementById('hrSpocSuggestions').style.display = 'none';
}
document.addEventListener("DOMContentLoaded", () => {
  loadHrUsers();
});

// Fix accordion height after dynamic change
function updateAccordionHeight() {
  const activeSection = document.querySelector(".accordion-section.active .accordion-content");
  if (activeSection) {
    activeSection.style.maxHeight = activeSection.scrollHeight + "px";
  }
}

document.addEventListener("DOMContentLoaded", () => {
  // Close popups when clicking outside (guard per page)
  const projectPopup = document.getElementById("projectFormPopup");
  if (projectPopup) {
    projectPopup.addEventListener("click", (e) => {
      if (e.target.id === "projectFormPopup") closePopup("projectFormPopup");
    });
  }

  const offerPopup = document.getElementById("offerFormPopup");
  if (offerPopup) {
    offerPopup.addEventListener("click", (e) => {
      if (e.target.id === "offerFormPopup") closePopup("offerFormPopup");
    });
  }
});

document.addEventListener("DOMContentLoaded", () => {
  // Form submission handlers
  const projectForm = document.querySelector('#projectFormPopup form');
  if (projectForm) {
    projectForm.addEventListener('submit', async (e) => {
      // Let projects.html handle its own form submission
      if (window.location.pathname.includes('projects.html')) return;

      e.preventDefault();
      const rawPayload = Object.fromEntries(new FormData(projectForm).entries());

      // Normalize bracket-suffixed keys and map departmentName → clientName
      // Skip bracketed (array) keys here; we'll collect them explicitly below.
      const payload = {};
      for (const [key, value] of Object.entries(rawPayload)) {
        // If this key is an indexed/array field (e.g. name[] or name[0]), defer processing
        if (key.includes('[')) continue;

        if (key === 'departmentName') {
          payload.clientName = value;
          payload.departmentName = value; // keep both for backward compat
        } else {
          payload[key] = value;
        }
      }
      payload.adminId = localStorage.getItem("userId");

      // For multi-value fields, collect all values from the form
      const hrSpocSelects = projectForm.querySelectorAll('[name="hrSpoc[]"]');
      if (hrSpocSelects.length > 0) {
        const vals = [];
        hrSpocSelects.forEach(sel => { if (sel.value) vals.push(sel.value); });
        payload.hrSpoc = vals.join(', ');
      }
      const desigInputs = projectForm.querySelectorAll('[name="designation[]"]');
      const jobInputs = projectForm.querySelectorAll('[name="jobResponsibilities[]"]');
      const eduInputs = projectForm.querySelectorAll('[name="educationalQualificationRequired[]"]');
      const expInputs = projectForm.querySelectorAll('[name="relevantExperienceRequired[]"]');
      const workLocInputs = projectForm.querySelectorAll('[name="designationWorkLocation[]"]');

      if (desigInputs.length > 0) {
        const desigs = [], jobs = [], edus = [], exps = [], locs = [];
        desigInputs.forEach(inp => { if (inp.value && inp.value.trim()) desigs.push(inp.value.trim()); });
        jobInputs.forEach(inp => { if (inp.value && inp.value.trim()) jobs.push(inp.value.trim()); });
        eduInputs.forEach(inp => { if (inp.value && inp.value.trim()) edus.push(inp.value.trim()); });
        expInputs.forEach(inp => { if (inp.value && inp.value.trim()) exps.push(inp.value.trim()); });
        workLocInputs.forEach(inp => { if (inp.value && inp.value.trim()) locs.push(inp.value.trim()); });

        payload.designation = desigs.join('|||');
        payload.jobResponsibilities = jobs.join('|||');
        payload.educationalQualificationRequired = edus.join('|||');
        payload.relevantExperienceRequired = exps.join('|||');
        payload.designationWorkLocation = locs.join('|||');
      }

      try {
        // Save to backend first. Use PUT when editing an existing project.
        let url = `${API_BASE}/projects`;
        let method = 'POST';
        if (window._editingProjectId) {
          url = `${API_BASE}/projects/${window._editingProjectId}`;
          method = 'PUT';
        }
        const response = await fetch(url, {
          method: method,
          headers: getAuthHeaders(),
          body: JSON.stringify(payload),
        });

        if (response.ok) {
          projectForm.reset();
          closePopup("projectFormPopup");

          // Update local cache: if editing, update existing project; else insert new
          if (window._editingProjectId) {
            try {
              const stored = JSON.parse(localStorage.getItem('projects') || '[]');
              const idx = stored.findIndex(p => p._id === window._editingProjectId);
              if (idx !== -1) {
                stored[idx] = Object.assign({}, stored[idx], payload);
                localStorage.setItem('projects', JSON.stringify(stored));
              }
            } catch (e) { }
            window._editingProjectId = null;
          } else {
            // Instantly inject into local cache so it appears in Offer dropdown without refresh
            saveProjectLocal(payload);
          }

          // Reload table from backend if we're on the projects page
          if (typeof loadProjectsFromBackend === 'function') {
            loadProjectsFromBackend();
          }

          // On offerletter.html: ask user if they want to post to website
          if ((window.location.pathname.includes('offerletter.html') || window.location.pathname.includes('/my-workspace')) && typeof showPostToWebsiteConfirm === 'function') {
            // Store payload for use by the post modal
            window._lastSavedProjectPayload = payload;
            showPostToWebsiteConfirm();
          } else {
            alert("Project saved successfully!");
          }
        } else {
          let errorMsg = "Unknown error";
          try {
            const errorData = await response.json();
            errorMsg = errorData.message || errorMsg;
          } catch (e) { }
          alert("Error saving project. Server says: " + errorMsg + ". Saving locally...");
          saveProjectLocal(payload);
        }
      } catch (error) {
        console.error("Error:", error);
        // Fallback: Persist locally so the table pages work even if backend isn't running
        saveProjectLocal(payload);
        alert("Project saved locally (backend unavailable)");
        projectForm.reset();
        closePopup("projectFormPopup");

        // Reload table from local storage if we're on the projects page
        if (typeof updateProjectTable === 'function') {
          updateProjectTable();
        }
      }
    });
  }

  const offerForm = document.querySelector('#offerFormPopup form');
  if (offerForm) {
    offerForm.addEventListener('submit', (e) => {
      e.preventDefault();
      generateOfferLetter();
    });
  }
});



const ONBOARDINGS_KEY = 'nisg_onboardings';
const getOnboardings = () => {
  try {
    const raw = localStorage.getItem(ONBOARDINGS_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch (_) {
    return [];
  }
};
const saveOnboardings = (arr) => localStorage.setItem(ONBOARDINGS_KEY, JSON.stringify(arr || []));
const normalizeMobile = (value) => (value || '').replace(/[^\d]/g, '');
const isEmployeeMode = () => localStorage.getItem('nisg_actor') === 'employee';
const currentEmployeeMobile = () => normalizeMobile(localStorage.getItem('nisg_employee_mobile') || '');

const upsertOnboarding = (record) => {
  // Safety check: always prefer email as loginId
  if (record.email && (!record.loginId || !record.loginId.includes('@'))) {
    record.loginId = record.email.toLowerCase();
  }
  if (record.loginId) record.loginId = record.loginId.toLowerCase();
  const list = getOnboardings();
  let idx = list.findIndex((x) => x && x.id === record.id);
  if (idx < 0 && record.mongoId) {
    idx = list.findIndex(
      (x) => x && (x.mongoId === record.mongoId || String(x.id) === String(record.mongoId))
    );
  }
  if (idx >= 0) list[idx] = { ...list[idx], ...record };
  else list.unshift(record);
  saveOnboardings(list);
  return record;
};

const findOnboardingByMobile = (mobile) => {
  const m = normalizeMobile(mobile);
  const list = getOnboardings();
  return list.find((x) => normalizeMobile(x?.mobileNumber) === m) || null;
};

const findEmployeeSessionOnboarding = () => {
  const loginKey = (localStorage.getItem('nisg_employee_login') || '').trim().toLowerCase();
  const mob = normalizeMobile(localStorage.getItem('nisg_employee_mobile'));
  const list = getOnboardings();
  return (
    list.find((x) => {
      if (!x) return false;
      const m = normalizeMobile(x.mobileNumber);
      const lid = String(x.loginId || '').toLowerCase();
      const em = String(x.email || '').toLowerCase();
      if (mob && m === mob) return true;
      if (loginKey && (lid === loginKey || em === loginKey)) return true;
      return false;
    }) || null
  );
};

const applyServerOnboardingToForm = (formEl, doc) => {
  if (!formEl || !doc || typeof doc !== 'object') return;
  const skip = new Set([
    '_id',
    '__v',
    'password',
    'createdAt',
    'updatedAt',
    'emailSentAt',
    'emailSentBy',
  ]);

  for (const [k, v] of Object.entries(doc)) {
    if (skip.has(k) || v === undefined || v === null) continue;

    if (k === 'insuranceMembers' && Array.isArray(v)) {
      const container = document.getElementById('insuranceTableBody');
      if (container) {
        container.innerHTML = '';
        v.forEach(m => {
          if (typeof window.addMember === 'function') window.addMember();
          const rows = container.querySelectorAll('tr');
          const row = rows[rows.length - 1];
          if (row) {
            const inputs = row.querySelectorAll('input, select');
            inputs.forEach(input => {
              if (input.name.includes('[name]')) input.value = m.name || '';
              if (input.name.includes('[relation]')) input.value = m.relation || '';
              if (input.name.includes('[gender]')) input.value = m.gender || '';
              if (input.name.includes('[dob]')) input.value = m.dob || '';
              if (input.name.includes('[age]')) input.value = m.age || '';
            });
          }
        });
      }
      continue;
    }

    if (k === 'nominees' && Array.isArray(v)) {
      const container = document.getElementById('nomineeContainer');
      if (container) {
        container.innerHTML = '';
        v.forEach(nom => {
          if (typeof window.addNomineeRow === 'function') window.addNomineeRow();
          const rows = container.querySelectorAll('.nominee-row');
          const row = rows[rows.length - 1];
          if (row) {
            const nameInput = row.querySelector('input[name*="[nomineeName]"]');
            const relInput = row.querySelector('input[name*="[relationshipWithEmployee]"]');
            if (nameInput) nameInput.value = nom.nomineeName || '';
            if (relInput) relInput.value = nom.relationshipWithEmployee || '';
          }
        });
      }
      continue;
    }

    if (k === 'documents' && Array.isArray(v)) {
      const container = document.getElementById('documentContainer');
      if (container) {
        container.innerHTML = '';
        v.forEach(d => {
          if (typeof window.addDocumentRow === 'function') window.addDocumentRow();
          const rows = container.querySelectorAll('.document-row');
          const row = rows[rows.length - 1];
          if (row) {
            const nameInput = row.querySelector('input[name*="[fileName]"]');
            const urlInput = row.querySelector('input[name*="[fileUrl]"]');
            const fileLink = row.querySelector('.file-link');
            if (nameInput) nameInput.value = d.fileName || '';
            if (urlInput) urlInput.value = d.fileUrl || '';
            if (fileLink && d.fileUrl) {
              fileLink.innerHTML = `<a href="${d.fileUrl}" target="_blank" style="color:#006db7;text-decoration:underline;">View Current PDF</a>`;
            }
          }
        });
      }
      continue;
    }

    if (typeof v === 'object') continue;

    const els = formEl.querySelectorAll(`[name="${CSS.escape(k)}"]`);
    els.forEach((el) => {
      if (!el) return;
      if (el.tagName === 'SELECT') {
        el.value = String(v);
      } else if (el.type === 'checkbox' || el.type === 'radio') {
        el.checked = (v === true || v === 'true' || v === 'yes' || v === el.value);
      } else {
        el.value = String(v);
      }
    });

    if (doc.ctc && !doc.monthlyCTC) {
      const ctcEl = formEl.querySelector('[name="monthlyCTC"]');
      if (ctcEl) ctcEl.value = String(doc.ctc);
    }
  }
};

const ensureViewModal = () => {
  if (document.getElementById('onboardingViewModal')) return;
  const wrapper = document.createElement('div');
  wrapper.id = 'onboardingViewModal';
  wrapper.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.55);display:none;align-items:center;justify-content:center;z-index:2000;padding:18px;';
  wrapper.innerHTML = `
        <div style="background:#fff;border-radius:10px;max-width:900px;width:100%;max-height:90vh;overflow:auto;position:relative;padding:16px 16px 18px;box-shadow:0 10px 30px rgba(0,0,0,.25);">
          <button type="button" id="onboardingViewClose" style="position:absolute;right:12px;top:10px;border:none;background:transparent;font-size:32px;color:#000;cursor:pointer;font-weight:bold;line-height:1;">✕</button>
          <div style="font-weight:800;color:#006db7;margin:0 0 10px;font-size:16px;">Onboarding — full record (all fields)</div>
          <div id="onboardingViewContent" style="white-space:normal;font-family:Arial, sans-serif;font-size:13px;line-height:1.5;color:#222;background:#fafafa;border:1px solid #eee;border-radius:8px;padding:12px;margin:0;"></div>
        </div>
      `;
  document.body.appendChild(wrapper);
  wrapper.addEventListener('click', (e) => {
    if (e.target === wrapper) wrapper.style.display = 'none';
  });
  wrapper.querySelector('#onboardingViewClose')?.addEventListener('click', () => {
    wrapper.style.display = 'none';
  });
};

// Convert HR/Employee flat form keys like `insuranceMembers[0][name]` into nested objects.
// This is needed because employee submission stores `submittedData` as flat key/value.
const parseBracketKey = (key) => {
  const parts = [];
  const baseMatch = key.match(/^([^\[]+)/);
  if (!baseMatch) return null;
  parts.push(baseMatch[1]);
  const bracketMatches = key.matchAll(/\[([^\]]*)\]/g);
  for (const m of bracketMatches) {
    const raw = m[1];
    if (raw === '') return null; // we don't support empty [] auto push
    const asNum = Number(raw);
    parts.push(Number.isNaN(asNum) ? raw : asNum);
  }
  return parts;
};

const setDeep = (obj, path, value) => {
  let cur = obj;
  for (let i = 0; i < path.length; i++) {
    const key = path[i];
    const isLast = i === path.length - 1;
    if (isLast) {
      cur[key] = value;
      return;
    }
    if (cur[key] == null || typeof cur[key] !== 'object') {
      const nextKey = path[i + 1];
      cur[key] = Number.isInteger(nextKey) ? [] : {};
    }
    cur = cur[key];
  }
};

const normalizeFlatOnboardingData = (flat) => {
  const out = {};
  const entries = Object.entries(flat || {});
  for (const [key, value] of entries) {
    const path = parseBracketKey(key);
    if (!path) {
      out[key] = value;
      continue;
    }
    setDeep(out, path, value);
  }
  return out;
};

const formatKvRow = (label, value) => {
  const v = value === undefined || value === null ? '' : String(value).trim();
  if (!v) return '';
  return `
        <div style="display:flex;gap:14px;margin:6px 0;">
          <div style="min-width:220px;font-weight:700;color:#006db7;">${escapeHtml(label)}</div>
          <div style="color:#222;flex:1;word-break:break-word;">${escapeHtml(v)}</div>
        </div>
      `;
};

const formatKvRowAlways = (label, value) => {
  const v =
    value === undefined || value === null || String(value).trim() === ''
      ? '—'
      : String(value).trim();
  return `
        <div style="display:flex;gap:14px;margin:6px 0;">
          <div style="min-width:220px;font-weight:700;color:#006db7;">${escapeHtml(label)}</div>
          <div style="color:#222;flex:1;word-break:break-word;">${escapeHtml(v)}</div>
        </div>
      `;
};

const renderInsuranceMembers = (members) => {
  const rowAlways = (m, idx) => {
    const title = `Member ${idx + 1}`;
    return `
            <div style="border:1px solid #eaeaea;border-radius:10px;padding:10px 12px;margin:12px 0;background:#fff;">
              <div style="font-weight:800;color:#006db7;margin-bottom:2px;">${escapeHtml(title)}</div>
              ${formatKvRowAlways('Name', m?.name)}
              ${formatKvRowAlways('Relation', m?.relation)}
              ${formatKvRowAlways('Gender', m?.gender)}
              ${formatKvRowAlways('DOB', m?.dob)}
              ${formatKvRowAlways('Age', m?.age != null && m?.age !== '' ? m.age : '')}
            </div>
          `;
  };

  if (!Array.isArray(members) || members.length === 0) {
    return `
        <div style="color:#555;font-size:13px;margin-top:6px;margin-bottom:8px;">No insurance members saved yet — template (all empty):</div>
        ${rowAlways({}, 0)}
      `;
  }

  return members.map((m, idx) => rowAlways(m, idx)).join('');
};

const renderUploadedDocuments = (docs) => {
  if (!Array.isArray(docs) || docs.length === 0) {
    return `<div style="color:#aaa;margin-top:8px;">No documents uploaded.</div>`;
  }

  return docs.map((doc, idx) => {
    if (!doc.fileName && !doc.fileUrl) return '';
    return `
      <div style="display:flex; justify-content:space-between; align-items:center; padding:10px 14px; border:1px solid #e2e8f0; border-radius:10px; margin-bottom:10px; background:#f8fafc; transition: all 0.2s hover:border-blue-200;">
        <div style="font-weight:700; color:#1e293b; font-size:14px;">${escapeHtml(doc.fileName || 'Unnamed Document')}</div>
        ${doc.fileUrl ? `<a href="${doc.fileUrl}" target="_blank" style="background:#006db7; color:#fff; text-decoration:none; padding:6px 14px; border-radius:6px; font-size:13px; font-weight:700; box-shadow: 0 2px 4px rgba(0,109,183,0.2);">View PDF</a>` : '<span style="color:#94a3b8; font-size:13px;">No file uploaded</span>'}
      </div>
    `;
  }).join('');
};

const renderOnboardingDetailsHTML = (normalized, recordMeta) => {
  const n = normalized || {};
  const meta = recordMeta || {};

  n.loginId = n.loginId || meta.loginId || '';
  const hasPw = Boolean(
    (n.password && String(n.password).trim()) || (meta.password && String(meta.password).trim())
  );

  const ts = (v) => {
    if (!v) return '';
    try {
      const d = new Date(v);
      return isNaN(d.getTime()) ? String(v) : d.toLocaleString();
    } catch (_) {
      return String(v);
    }
  };

  const header = `
        <div style="display:flex;gap:18px;flex-wrap:wrap;align-items:flex-start;margin-bottom:10px;">
          <div style="min-width:260px;">
            <div style="font-weight:900;color:#006db7;font-size:15px;margin-bottom:4px;">${escapeHtml(n.employeeName || meta.employeeName || 'Employee')}</div>
            ${formatKvRowAlways('Employee Designation', n.employeeDesignation)}
            ${formatKvRowAlways('Project', `${n.projectName || ''}${n.projectCode ? ' (' + n.projectCode + ')' : ''}`.trim() || '')}
          </div>
          <div style="min-width:220px;">
            ${formatKvRowAlways('Status', meta.status || n.status)}
            ${formatKvRowAlways('Email sent at', ts(meta.emailSentAt))}
            ${formatKvRowAlways('Record created', ts(meta.createdAt))}
            ${formatKvRowAlways('Last updated', ts(meta.updatedAt))}
            ${formatKvRowAlways('Submitted At', n.submittedAt || meta.submittedAt)}
          </div>
        </div>
      `;

  const sectionA = `
        <div style="margin-top:12px;">
          <div style="font-weight:900;color:#006db7;margin:10px 0 8px;font-size:14px;">A. Employee Information</div>
          ${formatKvRowAlways('Project Name', n.projectName)}
          ${formatKvRowAlways('Project Code', n.projectCode)}
          ${formatKvRowAlways('Client', n.client)}
          ${formatKvRowAlways('Ministry/State', n.ministryState)}
          ${formatKvRowAlways('Base Location', n.baseLocation)}
          ${formatKvRowAlways('Work Location', n.workLocation)}
          ${formatKvRowAlways('Billing State', n.billingState)}
          ${formatKvRowAlways('BU Code', n.buCode)}
          ${formatKvRowAlways('Account Manager', n.accountManager)}
          ${formatKvRowAlways('Reporting Manager', n.reportingManager)}
          ${formatKvRowAlways('Start Year', n.startYear)}
          ${formatKvRowAlways('Employee Name', n.employeeName)}
          ${formatKvRowAlways('Employee Designation', n.employeeDesignation)}
          ${formatKvRowAlways('Employee Code', n.employeeCode)}
          ${(() => {
      let hrSpocDisplay = n.hrSpoc || '';
      if (hrSpocDisplay && !hrSpocDisplay.includes('(')) {
        const user = (hrUsersList || []).find(u => u.email === hrSpocDisplay);
        if (user) hrSpocDisplay = `${user.name} (${user.email})`;
      }
      return formatKvRowAlways('HR SPOC', hrSpocDisplay);
    })()}
          ${formatKvRowAlways('Mobile Number', n.mobileNumber)}
          ${formatKvRowAlways('Login ID (Email)', n.loginId)}
          ${formatKvRowAlways('Password (employee login)', hasPw ? '•••••••• (saved on server)' : '')}
          ${formatKvRowAlways('Email', n.email)}
          ${formatKvRowAlways('Official Email', n.officialEmail)}
          ${formatKvRowAlways('Date of Birth', n.dateOfBirth)}
          ${formatKvRowAlways('Date of Joining', n.dateOfJoining)}
          ${formatKvRowAlways('Gender', n.gender)}
          ${formatKvRowAlways('State', n.state)}
          ${formatKvRowAlways('City/District', n.cityDistrict)}
          ${formatKvRowAlways('PAN Number', n.panNumber)}
          ${formatKvRowAlways('Aadhaar Number', n.aadhaarNumber)}
          ${formatKvRowAlways('UAN Number', n.uanNumber)}
          ${formatKvRowAlways('Marital Status', n.maritalStatus)}
          ${formatKvRowAlways('Spouse Name', n.spouseName)}
          ${formatKvRowAlways('Father Name', n.fatherName)}
          ${formatKvRowAlways('Mother Name', n.motherName)}
        </div>
      `;

  const sectionB = `
        <div style="margin-top:12px;">
          <div style="font-weight:900;color:#006db7;margin:10px 0 8px;font-size:14px;">B. Payroll Information</div>
          ${formatKvRowAlways('Bank Name', n.bankName)}
          ${formatKvRowAlways('Bank Account Number', n.bankAccountNumber)}
          ${formatKvRowAlways('IFSC Code', n.ifscCode)}
          ${formatKvRowAlways('CTC', n.monthlyCTC || n.ctc)}
          ${formatKvRowAlways('Basic Pay', n.basic)}
          ${formatKvRowAlways('DA Allowance', n.daAllowance)}
          ${formatKvRowAlways('CCA', n.cca)}
          ${formatKvRowAlways('Child Hostel', n.childHostel)}
          ${formatKvRowAlways('HRA', n.hra)}
          ${formatKvRowAlways('Special Allowance', n.specialAllowance)}
          ${formatKvRowAlways('Employers Contribution to EPF', n.employersContributionToEPF)}
          ${formatKvRowAlways('Gratuity', n.gratuity)}
          ${formatKvRowAlways('Books & Magazine Allowance', n.booksAndMagazineAllowance)}
          ${formatKvRowAlways('EDUALL', n.eduall)}
          ${formatKvRowAlways('Uniform Allowance', n.uniformAllowance)}
          ${formatKvRowAlways('Communication Allowance', n.communicationAllowance)}
          ${formatKvRowAlways('DRVALL', n.drvall)}
          ${formatKvRowAlways('FULALL', n.fulall)}
          ${formatKvRowAlways('SODEXO', n.sodexo)}
          ${formatKvRowAlways('Gift', n.gift)}
          ${formatKvRowAlways('LTARIM', n.ltarim)}
        </div>
      `;

  const sectionC = `
        <div style="margin-top:12px;">
          <div style="font-weight:900;color:#006db7;margin:10px 0 8px;font-size:14px;">C. PF Information</div>
          ${formatKvRowAlways('UAN Number (PF block)', n.uanNumber)}
          ${n.nominees && Array.isArray(n.nominees) && n.nominees.length > 0
      ? n.nominees.map((nom, i) => `
                <div style="border:1px solid #eaeaea;border-radius:10px;padding:10px 12px;margin:8px 0;background:#f9f9f9;">
                  <div style="font-weight:800;color:#006db7;margin-bottom:4px;">Nominee ${i + 1}: ${nom.nomineeName || ''}</div>
                  ${formatKvRowAlways('Relation', nom.relationshipWithEmployee)}
                </div>`).join('')
      : (n.nomineeName ? `
                <div style="border:1px solid #eaeaea;border-radius:10px;padding:10px 12px;margin:8px 0;background:#f9f9f9;">
                  ${formatKvRowAlways('Nominee Name', n.nomineeName)}
                  ${formatKvRowAlways('Relationship', n.relationshipWithEmployee)}
                </div>` : '<div style="color:#aaa;margin:8px 0;">No nominee found.</div>')
    }
          ${formatKvRowAlways('EPS Membership', n.epsMembership)}
          ${formatKvRowAlways('Date of Leaving Previous Employment', n.dateOfLeavingPreviousEmployment)}
        </div>
      `;

  const sectionD = `
        <div style="margin-top:12px;">
          <div style="font-weight:900;color:#006db7;margin:10px 0 8px;font-size:14px;">D. Insurance Information</div>
          ${renderInsuranceMembers(n.insuranceMembers)}
        </div>
      `;

  const sectionE = `
        <div style="margin-top:12px;">
          <div style="font-weight:900;color:#006db7;margin:10px 0 8px;font-size:14px;">E. Uploaded Documents</div>
          ${renderUploadedDocuments(n.documents)}
        </div>
      `;

  let sectionCredentials = '';
  if (!isEmployeeMode()) {
    sectionCredentials = `
      <div style="margin-top:20px; padding:15px; background:#fff3cd; border:1px solid #ffeeba; border-radius:8px;">
        <div style="font-weight:900; color:#856404; margin-bottom:8px; font-size:14px; border-bottom:1px solid #ffeeba; padding-bottom:5px;">Employee Credentials (HR/Admin Only)</div>
        <div style="display:flex; flex-direction:column; gap:5px;">
          <div><strong>Username:</strong> <span style="font-family:monospace; background:#fff; padding:2px 6px; border-radius:4px;">${escapeHtml(n.loginId || 'N/A')}</span></div>
          <div><strong>Password:</strong> <span style="font-family:monospace; background:#fff; padding:2px 6px; border-radius:4px;">${escapeHtml(n.password || meta.password || 'N/A')}</span></div>
        </div>
        <div style="font-size:11px; color:#856404; margin-top:8px;">* Use these credentials to assist the employee if they cannot log in.</div>
      </div>
    `;
  }

  return `
        <div>${header}${sectionA}${sectionB}${sectionC}${sectionD}${sectionE}${sectionCredentials}</div>
      `;
};

let currentOnboardingData = [];
let activeProjectTable = null;

const fetchOnboardingData = async () => {
  let listAll = [];
  const token = localStorage.getItem('token');
  try {
    const res = await fetch(`${API_BASE}/onboarding/list?filterBySpoc=true`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    const j = await res.json();
    if (j.success && Array.isArray(j.items) && j.items.length > 0) {
      listAll = j.items.map((doc) => {
        const id = String(doc._id);
        const created = doc.createdAt ? new Date(doc.createdAt) : null;
        const emailSent = doc.emailSentAt ? new Date(doc.emailSentAt) : null;
        let status = 'draft';
        let statusText = 'Draft';
        if (doc.status === 'submitted') {
          status = 'submitted';
          statusText = 'Submitted';
        } else if (doc.emailSentAt) {
          status = 'sent';
          statusText = 'Waiting for Response';
        }
        return {
          ...doc,
          id,
          mongoId: id,
          employeeName: String(doc.employeeName || '').trim(),
          email: String(doc.email || doc.loginId || '').trim(),
          projectName: String(doc.projectName || '').trim(),
          projectCode: String(doc.projectCode || '').trim(),
          dateSent: emailSent
            ? emailSent.toLocaleDateString()
            : created
              ? created.toLocaleDateString()
              : '',
          status,
          statusText,
          loginId: doc.loginId || '',
          password: doc.password || '',
        };
      });
    }
  } catch (err) {
    console.warn('Could not load onboarding from server:', err);
  }

  if (listAll.length === 0) {
    const local = getOnboardings();
    listAll = local.map((o) => ({
      ...o,
      mongoId: o.mongoId || o.id,
      statusText:
        o.status === 'submitted'
          ? 'Submitted'
          : o.status === 'sent'
            ? 'Waiting for Response'
            : 'Draft',
    }));
  }
  currentOnboardingData = listAll;
  return listAll;
};

const renderProjectCards = async () => {
  const cardsContainer = document.getElementById('projectCardsView');
  if (!cardsContainer) return;

  // Always prefer fresh onboarding data from the server as the source-of-truth
  // (fall back to cached `currentOnboardingData` only if API fails).
  let data = [];
  try {
    data = await fetchOnboardingData();
  } catch (err) {
    console.warn('renderProjectCards: could not fetch onboarding data, using cache', err);
    data = currentOnboardingData || [];
  }

  const searchProjectEl = document.getElementById('searchProject');
  const projectSearchTerm = (searchProjectEl?.value || '').trim().toLowerCase();

  // Debug logs: total onboarding records fetched
  try {
    console.log('[Onboarding] renderProjectCards: total records =', Array.isArray(data) ? data.length : 0);
  } catch (e) { /* ignore */ }

  // Group by projectCode when available, otherwise by projectName.
  // Key format: <code>::<name> or <name>::
  const grouped = {};
  data.forEach(o => {
    const code = (o.projectCode || '').trim();
    const name = (o.projectName || '').trim() || (code ? `Project ${code}` : 'Unassigned');
    const key = code ? `${code}::${name}` : `name::${name}`;
    if (!grouped[key]) grouped[key] = { name, code, count: 0 };
    grouped[key].count++;
  });

  cardsContainer.innerHTML = '';

  const sorted = Object.values(grouped).sort((a, b) => {
    // sort by name then code
    const na = (a.name || '').toLowerCase();
    const nb = (b.name || '').toLowerCase();
    if (na === nb) return (a.code || '').localeCompare(b.code || '');
    return na.localeCompare(nb);
  });

  // Debug logs: unique project count and grouping keys
  try {
    const keys = Object.keys(grouped);
    console.log('[Onboarding] renderProjectCards: unique projects =', keys.length);
    console.log('[Onboarding] renderProjectCards: grouping keys =', keys.slice(0, 100));
  } catch (e) { /* ignore */ }

  let hasMatches = false;
  sorted.forEach(p => {
    if (projectSearchTerm) {
      if (!p.name.toLowerCase().includes(projectSearchTerm) && !(p.code || '').toLowerCase().includes(projectSearchTerm)) {
        return;
      }
    }
    hasMatches = true;

    const div = document.createElement('div');
    div.className = 'project-card';
    div.onclick = () => showProjectTable(p.name, p.code);
    div.innerHTML = `
      <div class="project-card-header">
        <h3 class="project-name">${escapeHtml(p.name)}</h3>
        ${p.code ? `<span class="project-code-badge">${escapeHtml(p.code)}</span>` : ''}
      </div>
      <div class="project-label">NISG Project</div>
      <div class="employee-count">
        <span>${p.count} Employee${p.count !== 1 ? 's' : ''}</span>
        <span class="view-table-link">View Table &rarr;</span>
      </div>
    `;
    cardsContainer.appendChild(div);
  });

  if (!hasMatches) {
    cardsContainer.innerHTML = '<div style="grid-column: 1/-1; text-align: center; color: #7f8c8d; padding: 40px;">No projects found matching the search.</div>';
  }
};

const showProjectTable = (projectName, projectCode) => {
  activeProjectTable = { name: projectName, code: projectCode };
  document.getElementById('projectCardsView').style.display = 'none';
  document.getElementById('onboardingTableView').style.display = 'block';
  
  const searchProjectEl = document.getElementById('searchProject');
  if (searchProjectEl) {
    searchProjectEl.value = '';
    searchProjectEl.placeholder = "Search disabled in table view";
    searchProjectEl.disabled = true;
    searchProjectEl.style.display = 'none';
  }

  const createBtn = document.querySelector('.create-form-btn');
  if (createBtn) {
    createBtn.style.display = 'none';
  }

  const titleEl = document.getElementById('onboardingPageTitle');
  if (titleEl) {
    titleEl.textContent = `${projectName}${projectCode ? ` (${projectCode})` : ''}`;
  }
  
  renderOnboardingTableIfAny();
};

const showCardsView = () => {
  activeProjectTable = null;
  const cardsView = document.getElementById('projectCardsView');
  const tableView = document.getElementById('onboardingTableView');
  if (cardsView) cardsView.style.display = 'grid';
  if (tableView) tableView.style.display = 'none';
  
  const searchProjectEl = document.getElementById('searchProject');
  if (searchProjectEl) {
    searchProjectEl.placeholder = "Search Project Name/Code";
    searchProjectEl.disabled = false;
    searchProjectEl.value = '';
    searchProjectEl.style.display = 'inline-block';
  }

  const createBtn = document.querySelector('.create-form-btn');
  if (createBtn) {
    createBtn.style.display = 'inline-block';
  }

  const titleEl = document.getElementById('onboardingPageTitle');
  if (titleEl) {
    titleEl.textContent = 'Employee Information Form';
  }
  
  const searchEl = document.getElementById('searchEmployee');
  if (searchEl) {
    searchEl.value = '';
  }

  const statusEl = document.getElementById('statusFilter');
  if (statusEl) {
    statusEl.value = 'all';
  }
  
  renderProjectCards();
};

const renderOnboardingTableIfAny = async () => {
  const tbody = document.getElementById('onboardingTableBody');
  if (!tbody) return;

  const searchEl = document.getElementById('searchEmployee');
  const statusEl = document.getElementById('statusFilter');
  const searchTerm = (searchEl?.value || '').trim().toLowerCase();
  const statusFilter = statusEl?.value || 'all';

  const mapStatusFilterToRecord = (value) => {
    if (!value) return null;
    if (value === 'all') return null;
    if (value === 'sent') return 'sent';
    if (value === 'waiting') return 'waiting';
    if (value === 'submitted') return 'submitted';
    if (value === 'department') return 'sent';
    if (value === 'review') return 'submitted';
    if (value === 'completed') return 'submitted';
    return null;
  };

  const mappedStatus = mapStatusFilterToRecord(statusFilter);

  // If table view is not active, we don't render table
  if (!activeProjectTable) {
     return;
  }

  const listAll = currentOnboardingData.length ? currentOnboardingData : await fetchOnboardingData();

  window.__nisgOnboardingTableCache = {};

  const list = listAll.filter((o) => {
    const pName = o.projectName || 'Unassigned';
    const pCode = o.projectCode || '';
    
    if (pName !== activeProjectTable.name || pCode !== activeProjectTable.code) {
       return false;
    }

    if (searchTerm) {
      const name = String(o.employeeName || '').toLowerCase();
      const email = String(o.email || '').toLowerCase();
      const mobile = String(o.mobileNumber || o.loginId || '').replace(/[^\d]/g, '');
      const mobileQ = mobile.includes(searchTerm.replace(/[^\d]/g, ''));
      if (!name.includes(searchTerm) && !email.includes(searchTerm) && !mobileQ) return false;
    }
    if (mappedStatus) {
      if (mappedStatus === 'waiting') {
        if (o.status !== 'sent') return false;
      } else if (o.status !== mappedStatus) return false;
    }
    return true;
  });

  tbody.innerHTML = '';

  if (list.length === 0) {
    tbody.innerHTML = `
          <tr>
            <td colspan="6" style="text-align:center;color:#7f8c8d;">No onboarding records found.</td>
          </tr>
        `;
    return;
  }

  list.forEach((o) => {
    const statusClass =
      o.status === 'submitted' ? 'submitted' : o.status === 'sent' ? 'waiting' : 'draft';
    let actionLabel = 'Send to Email';
    let actionDisabled = '';
    let isReminder = false;
    if (o.status === 'submitted') {
      actionLabel = 'Send Reminder';
      actionDisabled = '';
      isReminder = true;
    } else if (o.status === 'sent') {
      actionLabel = 'Email Sent';
      actionDisabled = 'disabled';
    }

    window.__nisgOnboardingTableCache[o.id] = o;

    const tr = document.createElement('tr');
    tr.dataset.projectName = o.projectName || '';
    tr.dataset.projectCode = o.projectCode || '';
    tr.innerHTML = `
          <td>${escapeHtml(o.employeeName || '')}</td>
          <td>${escapeHtml(o.email || '')}</td>
          <td>${escapeHtml(o.dateSent || '')}</td>
          <td class="status ${statusClass}">${escapeHtml(o.statusText || '')}</td>
          <td><button type="button" class="${isReminder ? 'reminder-btn' : 'notify-btn'}" data-onboarding-id="${escapeHtml(o.id)}" ${actionDisabled} style="border:none;padding:6px 12px;border-radius:4px;cursor:pointer;font-weight:600;${isReminder ? 'background:#ffc107;color:#000;' : 'background:#007bff;color:#fff;'}">${actionLabel}</button></td>
          <td><button type="button" class="view-form-btn" data-view-id="${escapeHtml(o.id)}" style="background:#17a2b8;color:#fff;border:none;padding:6px 12px;border-radius:4px;cursor:pointer;">View</button></td>
        `;
    tbody.appendChild(tr);
  });

  if (tbody.dataset.nisgClickListenerAdded !== 'true') {
    tbody.dataset.nisgClickListenerAdded = 'true';
    tbody.addEventListener('click', async (e) => {
      const viewBtn = e.target?.closest('button[data-view-id]');
      if (viewBtn) {
        const vid = viewBtn.getAttribute('data-view-id');
        ensureViewModal();
        const modal = document.getElementById('onboardingViewModal');
        const content = document.getElementById('onboardingViewContent');
        if (!content || !modal) return;
        content.innerHTML = '<div style="padding:12px;color:#666;">Loading…</div>';
        modal.style.display = 'flex';
        try {
          const tokenView = localStorage.getItem('token');
          const res = await fetch(`${API_BASE}/onboarding/view/${vid}`, {
            headers: tokenView ? { Authorization: `Bearer ${tokenView}` } : {},
          });
          const j = await res.json();
          if (j.success && j.onboarding) {
            const row = { ...j.onboarding };
            const normalized = normalizeFlatOnboardingData(row);
            const bodyHtml = renderOnboardingDetailsHTML(normalized, row);

            let toolbar = `<div style="margin-top:14px;padding-top:12px;border-top:1px solid #ddd;display:flex;gap:10px;flex-wrap:wrap;align-items:center;">
<button type="button" data-nisg-hr-edit="${escapeHtml(vid)}" style="background:#28a745;color:#fff;border:none;padding:10px 18px;border-radius:6px;cursor:pointer;font-weight:600;">Edit in form</button>
<span style="font-size:12px;color:#666;">Opens the onboarding form with all fields; save to update this employee record.</span>
</div>`;

            if (!isEmployeeMode()) {
              toolbar += `
                <div style="text-align:center;margin-top:24px;border-top:2px solid #eee;padding-top:16px;width:100%;">
                  <button type="button" id="sentToPayrollBtn"
                    style="background:linear-gradient(135deg, #006db7, #004a8c); color:white; border:none; padding:12px 28px; font-size:15px; font-weight:700; border-radius:8px; cursor:pointer; transition:all 0.3s;"
                    onmouseover="this.style.transform='translateY(-2px)'; this.style.boxShadow='0 4px 12px rgba(0,109,183,0.4)'"
                    onmouseout="this.style.transform='translateY(0)'; this.style.boxShadow='none'">
                    📤 Sent to Payroll
                  </button>
                </div>`;
            }

            content.innerHTML = bodyHtml + toolbar;

            const payrollBtn = document.getElementById('sentToPayrollBtn');
            if (payrollBtn) {
              payrollBtn.onclick = () => {
                sentToPayroll(row.employeeName || '', row.projectName || '', row.employeeCode || '');
              };
            }
          } else {
            content.innerHTML = '<div style="color:#c00;">Could not load this form.</div>';
          }
        } catch (_) {
          content.innerHTML = '<div style="color:#c00;">Network error.</div>';
        }
        return;
      }

      const btn = e.target?.closest('button[data-onboarding-id]');
      if (!btn || btn.disabled) return;
      const id = btn.getAttribute('data-onboarding-id');
      const o = window.__nisgOnboardingTableCache[id];
      if (!o) return;

      const token2 = localStorage.getItem('token');
      if (!token2) {
        alert('Please login as HR first.');
        return;
      }

      // Handle Send Reminder
      if (btn.classList.contains('reminder-btn')) {
        if (!o.email) {
          alert('Cannot send reminder: Employee email is missing.');
          return;
        }

        const msg = prompt('Enter the reminder message to send to the employee regarding their onboarding form:', 'Please review and update your onboarding details. Some information is missing or incorrect.');
        if (!msg) return;

        btn.textContent = 'Sending...';
        btn.disabled = true;

        try {
          const payload = {
            to: o.email,
            subject: 'Action Required: Update your NISG Onboarding Form',
            body: msg,
            hrName: localStorage.getItem('userName') || 'HR Department',
          };

          const response = await fetch(`${API_BASE}/email/send-email`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token2}`,
            },
            body: JSON.stringify(payload),
          });

          if (!response.ok) {
            const err = await response.json().catch(() => ({}));
            if (err?.code === 'EMAIL_NOT_CONNECTED' || response.status === 403) {
              alert('⚠️ Your email is not connected.\\n\\nPlease go to Profile → Email Account and connect your Gmail or Outlook to send emails.');
            } else {
              alert(`Failed to send reminder: ${err.message || response.statusText}`);
            }
          } else {
            alert('Reminder sent successfully!');
          }
        } catch (err) {
          alert('Network error while sending reminder.');
        } finally {
          btn.textContent = 'Send Reminder';
          btn.disabled = false;
        }
        return;
      }

      // Standard Send to Email for drafted/waiting
      if (o.status === 'submitted' || o.status === 'sent') return;

      // (token2 already defined)

      if (!o.loginId || !o.password) {
        alert('Missing login details for this row. Ensure you are logged in as HR and the record was saved on the server.');
        return;
      }

      try {
        const payload = {
          loginId: o.loginId,
          password: o.password,
          employeeEmail: o.email || '',
          employeeName: o.employeeName || '',
        };

        const response = await fetch(`${API_BASE}/onboarding/send-credentials-email`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token2}`,
          },
          body: JSON.stringify(payload),
        });

        if (!response.ok) {
          const err = await response.json().catch(() => ({}));
          const serverMsg = err?.message || `Email send failed (HTTP ${response.status})`;

          // Handle email not connected error
          if (err?.code === 'EMAIL_NOT_CONNECTED' || response.status === 403) {
            alert('⚠️ Your email is not connected.\n\nPlease go to Profile → Email Account and connect your Gmail or Outlook to send emails.');
            return;
          }

          const isConfigLike =
            response.status === 500 ||
            response.status === 501 ||
            /smtp|mail|auth|password|credential/i.test(serverMsg);
          if (isConfigLike) {
            alert(`Send to Email failed: ${serverMsg}`);
            return;
          }
          throw new Error(serverMsg);
        }

        await response.json().catch(() => ({}));
        alert('Email sent successfully.');
        renderOnboardingTableIfAny().catch(() => { });
      } catch (err) {
        console.warn('Email send failed, fallback to mailto:', err);
        const employeeEmail = o.email || '';
        const employeeLink = `employee-login.html?loginId=${encodeURIComponent(o.loginId)}&password=${encodeURIComponent(o.password)}`;
        const subject = 'NISG HR - Your Onboarding Login Details';
        const body = [
          `Hello ${o.employeeName || ''},`,
          '',
          'Your NISG HR onboarding access is ready.',
          '',
          `Login ID: ${o.loginId}`,
          `Password: ${o.password}`,
          '',
          `Login link: ${employeeLink}`,
          '',
        ].join('\n');

        if (employeeEmail) {
          window.location.href = `mailto:${employeeEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
        } else {
          alert(body);
        }
      }
    });
  }
};

document.addEventListener("DOMContentLoaded", () => {
  // Render HR table (onboarding management page)
  showCardsView();

  // Hook up top filters (search + status)
  const searchProjectInput = document.getElementById('searchProject');
  const searchInput = document.getElementById('searchEmployee');
  const statusFilter = document.getElementById('statusFilter');
  let _filterTimer = null;

  const handleFilterInput = () => {
    clearTimeout(_filterTimer);
    _filterTimer = setTimeout(() => {
      if (activeProjectTable) {
        renderOnboardingTableIfAny().catch(() => { });
      } else {
        renderProjectCards().catch(() => { });
      }
    }, 250);
  };

  if (searchProjectInput) {
    searchProjectInput.addEventListener('input', handleFilterInput);
  }
  if (searchInput) {
    searchInput.addEventListener('input', handleFilterInput);
  }
  if (statusFilter) {
    statusFilter.addEventListener('change', () => {
       if (activeProjectTable) {
         renderOnboardingTableIfAny().catch(() => { });
       } else {
         renderProjectCards().catch(() => { });
       }
    });
  }
});

document.addEventListener("DOMContentLoaded", () => {
  const onboardingForm = document.getElementById('onboardingForm');
  if (onboardingForm) {
    const nameEl =
      onboardingForm.querySelector('[name="employeeName"]') ||
      document.getElementById('employeeName');
    const mobileEl =
      onboardingForm.querySelector('input[name="mobileNumber"]') ||
      onboardingForm.querySelector('input[name="mobile"]');
    const emailEl =
      onboardingForm.querySelector('input[name="email"]') ||
      onboardingForm.querySelector('input[name="officialEmail"]');

    const ensureCredBox = () => {
      let box = document.getElementById('generatedCredentialsBox');
      if (box) return box;

      box = document.createElement('div');
      box.id = 'generatedCredentialsBox';
      box.style.marginTop = '16px';
      box.style.padding = '12px 14px';
      box.style.border = '1px solid #d9d9d9';
      box.style.borderRadius = '8px';
      box.style.background = '#fff';
      box.style.boxShadow = '0 1px 2px rgba(0,0,0,0.06)';
      box.style.display = 'none';

      // Place above action buttons if possible, otherwise at end of form
      const actions = onboardingForm.querySelector('.action-buttons');
      if (actions && actions.parentElement) {
        actions.parentElement.insertBefore(box, actions);
      } else {
        onboardingForm.appendChild(box);
      }
      return box;
    };

    const makePassword = (employeeName, mobileDigits) => {
      const n = (employeeName || '').trim().replace(/\s+/g, ' ');
      const initials = n
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map(w => w[0].toUpperCase())
        .join('');
      const base = (n.replace(/[^a-zA-Z]/g, '').slice(0, 3) || 'EMP').toUpperCase();
      const last4 = (mobileDigits || '').slice(-4).padStart(4, '0');
      const rand = String(Math.floor(10 + Math.random() * 90)); // 2 digits
      return `${base}${initials}${last4}${rand}`;
    };

    const getExistingCredsIfMatch = (name, mobileDigits) => {
      try {
        const raw = localStorage.getItem('nisg_onboarding_latest');
        if (!raw) return null;
        const obj = JSON.parse(raw);
        if (!obj) return null;
        if ((obj.employeeName || '') === (name || '') && (obj.mobileNumber || '') === (mobileDigits || '')) {
          return obj;
        }
      } catch (_) { }
      return null;
    };

    const updateGeneratedCreds = (forceShow = false) => {
      const employeeName = (nameEl?.value || '').trim();
      const mobileDigits = normalizeMobile(mobileEl?.value || '');
      const emailValue = (emailEl?.value || '').trim();
      const box = ensureCredBox();

      if (!employeeName || !emailValue) {
        if (!forceShow) {
          box.style.display = 'none';
        }
        return null;
      }

      const existingLatest = getExistingCredsIfMatch(employeeName, mobileDigits);
      const existingOnboarding = findOnboardingByMobile(mobileDigits);
      const loginId = emailValue.toLowerCase(); // login ID = email address (lowercase)
      const password = existingOnboarding?.password || existingLatest?.password || makePassword(employeeName, mobileDigits);

      // Hide credentials from HR UI as requested - they are only sent to employee email
      box.style.display = 'none';
      box.innerHTML = '';

      const result = { employeeName, mobileNumber: mobileDigits, loginId, password };
      console.log('Generated onboarding credentials:', result);
      return result;
    };

    if (nameEl) nameEl.addEventListener('change', () => updateGeneratedCreds());
    if (mobileEl) mobileEl.addEventListener('input', () => updateGeneratedCreds());
    if (emailEl) emailEl.addEventListener('input', () => updateGeneratedCreds());

    const saveDraftFromForm = (id, employeeName, mobileDigits, loginId, password, mongoId) => {
      const formObj = {};
      try {
        const fd = new FormData(onboardingForm);
        for (const [k, v] of fd.entries()) {
          if (k in formObj) continue; // keep first for duplicate keys
          formObj[k] = v;
        }
      } catch (_) { }

      const rec = {
        id,
        mongoId: mongoId ? String(mongoId) : undefined,
        employeeName,
        mobileNumber: mobileDigits,
        loginId,
        password,
        email: formObj.email || formObj.officialEmail || '',
        dateSent: new Date().toLocaleDateString(),
        status: 'waiting',
        draftData: formObj,
        submittedData: null,
        updatedAt: new Date().toISOString(),
      };
      upsertOnboarding(rec);
      return rec;
    };

    const loadDraftIntoForm = (draftObj) => {
      if (!draftObj) return;
      Object.entries(draftObj).forEach(([k, v]) => {
        const el = onboardingForm.querySelector(`[name="${CSS.escape(k)}"]`);
        if (!el) return;
        if (el.tagName === 'SELECT') {
          el.value = v;
        } else if (el.type === 'checkbox' || el.type === 'radio') {
          // ignore for now
        } else {
          el.value = v;
        }
      });

      if (draftObj.ctc && !draftObj.monthlyCTC) {
        const ctcEl = onboardingForm.querySelector('[name="monthlyCTC"]');
        if (ctcEl) ctcEl.value = draftObj.ctc;
      }
    };

    // After submit, native `form.reset()` doesn't clear some dynamic containers
    // (like insurance member rows / generated credentials box). This keeps the UI fresh.
    const resetOnboardingUI = () => {
      onboardingForm.reset();

      const insuranceBody = document.getElementById('insuranceTableBody');
      if (insuranceBody) insuranceBody.innerHTML = '';

      const credsBox = document.getElementById('generatedCredentialsBox');
      if (credsBox) {
        credsBox.innerHTML = '';
        credsBox.style.display = 'none';
      }
    };

    // Employee mode: load HR-filled data from server, then local draft overlay (employee can edit all fields)
    if (isEmployeeMode()) {
      (async () => {
        try {
          let doc = null;
          const sid = localStorage.getItem('nisg_onboarding_submission_id');
          if (sid) {
            console.log('[isEmployeeMode] Fetching by ID:', sid);
            const r = await fetch(`${API_BASE}/onboarding/view/${sid}`);
            const j = await r.json();
            console.log('[isEmployeeMode] ID fetch response:', j.success, j.onboarding ? 'Found' : 'Not Found');
            if (j.success && j.onboarding) doc = j.onboarding;
          }
          if (!doc) {
            console.log('[isEmployeeMode] No SID or fetch failed, fetching list...');
            const r = await fetch(`${API_BASE}/onboarding/list`);
            const j = await r.json();
            const items = j.items || [];
            const login = (localStorage.getItem('nisg_employee_login') || '').trim().toLowerCase();
            const mob = normalizeMobile(localStorage.getItem('nisg_employee_mobile'));
            console.log('[isEmployeeMode] Searching for login:', login, 'or mob:', mob);
            doc =
              items.find(
                (row) =>
                  String(row.loginId || '').toLowerCase() === login ||
                  String(row.email || '').toLowerCase() === login ||
                  (mob && normalizeMobile(row.mobileNumber) === mob)
              ) || null;
            if (doc) console.log('[isEmployeeMode] Found in list:', doc._id);
          }
          if (doc && onboardingForm) {
            console.log('[isEmployeeMode] Applying doc to form:', doc._id);
            applyServerOnboardingToForm(onboardingForm, doc);
            if (doc._id) localStorage.setItem('nisg_onboarding_submission_id', String(doc._id));
          } else {
            console.warn('[isEmployeeMode] No doc found for this employee');
          }
        } catch (_) { }
        const existing = findEmployeeSessionOnboarding() || findOnboardingByMobile(currentEmployeeMobile());
        if (existing?.draftData) loadDraftIntoForm(existing.draftData);
        if (nameEl && existing?.employeeName) nameEl.value = existing.employeeName;
        if (mobileEl && existing?.mobileNumber) mobileEl.value = existing.mobileNumber;
        updateGeneratedCreds(true);
      })();
    }

    // Employee mode: keep saving draft while typing (so half-filled is preserved)
    const draftSaveHandler = () => {
      if (!isEmployeeMode()) return;
      const creds = updateGeneratedCreds(true);
      if (!creds) return;
      const existing = findEmployeeSessionOnboarding() || findOnboardingByMobile(creds.mobileNumber);
      const id = existing?.id || `ob_${Date.now()}_${Math.random().toString(16).slice(2)}`;
      saveDraftFromForm(
        id,
        creds.employeeName,
        creds.mobileNumber,
        creds.loginId,
        existing?.password || creds.password,
        existing?.mongoId
      );
    };
    onboardingForm.addEventListener('input', () => {
      // throttle-ish
      clearTimeout(onboardingForm._draftTimer);
      onboardingForm._draftTimer = setTimeout(draftSaveHandler, 400);
    });

    onboardingForm.addEventListener('submit', async (e) => {
      e.preventDefault();

      const creds = updateGeneratedCreds(true);
      if (!creds) {
        alert('Please enter Employee Name and Email Address to generate Login credentials.');
        return;
      }

      const existing = isEmployeeMode()
        ? findEmployeeSessionOnboarding() || findOnboardingByMobile(creds.mobileNumber)
        : findOnboardingByMobile(creds.mobileNumber);
      const id = existing?.id || `ob_${Date.now()}_${Math.random().toString(16).slice(2)}`;

      // Collect form data
      const formObj = {};
      try {
        const fd = new FormData(onboardingForm);
        for (const [k, v] of fd.entries()) {
          if (k in formObj) continue;
          formObj[k] = v;
        }
      } catch (_) { }

      const resolvedEmail = (
        String(formObj.email || '').trim() ||
        String(formObj.officialEmail || '').trim() ||
        String(existing?.email || '').trim() ||
        creds.loginId
      ).toLowerCase();
      const passwordFinal =
        (typeof window !== 'undefined' && window.__nisgHrEditingPassword
          ? String(window.__nisgHrEditingPassword)
          : '') ||
        existing?.password ||
        creds.password;

      let submissionId = '';
      if (isEmployeeMode()) {
        submissionId =
          localStorage.getItem('nisg_onboarding_submission_id') ||
          (existing && existing.mongoId ? String(existing.mongoId) : '');
      } else {
        submissionId =
          localStorage.getItem('nisg_hr_edit_submission_id') ||
          (existing && existing.mongoId ? String(existing.mongoId) : '');
      }

      const onboardingData = new FormData(onboardingForm);
      // Add missing fields to FormData
      onboardingData.set('employeeName', creds.employeeName);
      onboardingData.set('mobileNumber', creds.mobileNumber);
      onboardingData.set('loginId', creds.loginId);
      onboardingData.set('password', passwordFinal);
      onboardingData.set('email', resolvedEmail);
      onboardingData.set('status', isEmployeeMode() ? 'submitted' : 'draft');
      if (isEmployeeMode()) {
        onboardingData.set('submittedAt', new Date().toISOString());
      }
      if (submissionId) {
        onboardingData.set('submissionId', submissionId);
      }

      // Check required fields before saving
      const requiredFields = {
        'Project Name': onboardingData.get('projectName'),
        'Project Code': onboardingData.get('projectCode'),
        'Employee Name': onboardingData.get('employeeName'),
        'Employee Designation': onboardingData.get('employeeDesignation'),
        'Date of Joining': onboardingData.get('dateOfJoining'),
        'Mobile Number': onboardingData.get('mobileNumber'),
      };
      const blankFields = Object.entries(requiredFields)
        .filter(([, v]) => !v || !String(v).trim())
        .map(([k]) => k);
      if (blankFields.length > 0) {
        alert(`Please fill in the following required fields:\n• ${blankFields.join('\n• ')}`);
        return;
      }

      // DEBUG: Log all FormData entries
      console.log('--- FormData contents ---');
      for (const pair of onboardingData.entries()) {
        console.log(pair[0] + ': ' + pair[1]);
      }
      console.log('-------------------------');
      console.log('FormData Object:', Object.fromEntries(onboardingData.entries()));

      // Save to backend
      let result = null;
      try {
        const response = await fetch(`${API_BASE}/onboarding`, {
          method: 'POST',
          body: onboardingData,
          headers: getAuthHeaders(false)
        });
        if (!response.ok) {
          const errData = await response.json().catch(() => ({}));
          throw new Error(errData.error || errData.message || 'Server error while saving onboarding');
        }
        result = await response.json();
        console.log('Onboarding saved:', result);
        if (result && result.id) {
          localStorage.setItem('nisg_onboarding_submission_id', String(result.id));
        }
      } catch (err) {
        console.error('Error saving to backend:', err);
        // Continue to save locally
      }

      if (!isEmployeeMode()) {
        const wasHrTableEdit = Boolean(localStorage.getItem('nisg_hr_edit_submission_id'));
        localStorage.removeItem('nisg_hr_edit_submission_id');
        if (typeof window !== 'undefined') window.__nisgHrEditingPassword = '';

        // HR action: generate credentials + save a draft (may be half-filled) + DO NOT REDIRECT
        const mongoId = result && result.id ? String(result.id) : '';
        const rec = saveDraftFromForm(
          id,
          creds.employeeName,
          creds.mobileNumber,
          creds.loginId,
          passwordFinal || existing?.password || creds.password,
          mongoId || existing?.mongoId
        );
        localStorage.setItem('nisg_onboarding_latest', JSON.stringify({ ...rec, createdAt: rec.updatedAt }));

        alert(
          wasHrTableEdit
            ? `Onboarding record updated for ${creds.employeeName}.`
            : `Onboarding form successfully generated for ${creds.employeeName}!\n\nThe Login credentials have been secured and will be sent to the employee's email address.`
        );
        // keep table updated if present
        renderOnboardingTableIfAny().catch(() => { });
        // optionally close popup
        const container = document.getElementById('onboardingFormContainer');
        if (container && container.style) container.style.display = 'none';
        // Reset form + dynamic UI
        resetOnboardingUI();
        return;
      }

      // Employee action: final submit -> mark Submitted + store full data
      const submittedRec = {
        id: existing?.id || id,
        mongoId: result && result.id ? String(result.id) : existing?.mongoId,
        employeeName: creds.employeeName,
        mobileNumber: creds.mobileNumber,
        loginId: creds.loginId,
        password: existing?.password || creds.password,
        email: formObj.email || formObj.officialEmail || existing?.email || '',
        dateSent: existing?.dateSent || new Date().toLocaleDateString(),
        status: 'submitted',
        draftData: existing?.draftData || formObj,
        submittedData: formObj,
        submittedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      upsertOnboarding(submittedRec);
      localStorage.setItem('nisg_onboarding_latest', JSON.stringify({ ...submittedRec, createdAt: submittedRec.updatedAt }));

      alert('Form submitted successfully!');

      // Clear local draft for this employee so it doesn't overwrite server data on next load
      if (submittedRec.id) {
        const list = getOnboardings();
        const filtered = list.filter(x => x && x.id !== submittedRec.id && x.mongoId !== submittedRec.mongoId);
        saveOnboardings(filtered);
      }
      localStorage.removeItem('nisg_onboarding_latest');

      // Do NOT call resetOnboardingUI() for employees, so they can see their submitted data
      // resetOnboardingUI(); 
    });
  }
});

window.nisgStartHREditOnboarding = async function (mongoId) {
  const token = localStorage.getItem('token');
  if (!token) {
    alert('Please login as HR to edit onboarding records.');
    return;
  }
  let doc;
  try {
    const res = await fetch(`${API_BASE}/onboarding/view/${mongoId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const j = await res.json();
    if (!j.success || !j.onboarding) {
      alert('Could not load this onboarding for editing.');
      return;
    }
    doc = j.onboarding;
  } catch (_) {
    alert('Network error while loading onboarding.');
    return;
  }

  const form = document.getElementById('onboardingForm');
  if (!form) {
    alert('Open this page from HR Onboarding Management (onboardingform.html).');
    return;
  }

  window.__nisgHrEditingPassword = doc.password ? String(doc.password) : '';
  localStorage.setItem('nisg_hr_edit_submission_id', String(mongoId));

  const modal = document.getElementById('onboardingViewModal');
  if (modal) modal.style.display = 'none';

  const tbody = document.getElementById('insuranceTableBody');
  if (tbody) {
    tbody.innerHTML = '';
    const members = Array.isArray(doc.insuranceMembers) ? doc.insuranceMembers : [];
    if (members.length === 0) {
      if (typeof addMember === 'function') addMember(true);
    } else {
      members.forEach((_, i) => {
        if (typeof addMember === 'function') addMember(i === 0);
      });
    }
    members.forEach((m, i) => {
      ['name', 'relation', 'gender', 'dob', 'age'].forEach((key) => {
        const el = form.querySelector(`[name="insuranceMembers[${i}][${key}]"]`);
        if (!el) return;
        const val = m[key];
        if (val !== undefined && val !== null && val !== '') el.value = String(val);
      });
      const relEl = form.querySelector(`[name="insuranceMembers[${i}][relation]"]`);
      if (relEl && relEl.disabled && m.relation && String(m.relation) !== 'Self') {
        relEl.removeAttribute('disabled');
        relEl.innerHTML = `
            <option value="">Select</option>
            <option value="Self">Self</option>
            <option value="Spouse">Spouse</option>
            <option value="Child">Child</option>
            <option value="Father">Father</option>
            <option value="Mother">Mother</option>
            <option value="Fatherinlaw">Father-in-Law</option>
            <option value="Motherinlaw">Mother-in-Law</option>
          `;
        relEl.value = String(m.relation);
      }
    });
  }

  // Nominees
  const nomineeContainer = document.getElementById('nomineeContainer');
  if (nomineeContainer) {
    nomineeContainer.innerHTML = '';
    const nominees = Array.isArray(doc.nominees) ? doc.nominees : [];
    if (nominees.length === 0) {
      if (typeof addNomineeRow === 'function') addNomineeRow();
    } else {
      nominees.forEach((nom, i) => {
        if (typeof addNomineeRow === 'function') addNomineeRow();
        const row = nomineeContainer.querySelectorAll('.nominee-row')[i];
        if (row) {
          const nameInput = row.querySelector('input[name*="[nomineeName]"]');
          const relInput = row.querySelector('input[name*="[relationshipWithEmployee]"]');
          if (nameInput) nameInput.value = nom.nomineeName || '';
          if (relInput) relInput.value = nom.relationshipWithEmployee || '';
        }
      });
    }
  }

  // Documents
  const docContainer = document.getElementById('documentContainer');
  if (docContainer) {
    docContainer.innerHTML = '';
    const docs = Array.isArray(doc.documents) ? doc.documents : [];
    if (docs.length === 0) {
      if (typeof addDocumentRow === 'function') addDocumentRow();
    } else {
      docs.forEach((d, i) => {
        if (typeof addDocumentRow === 'function') addDocumentRow();
        const row = docContainer.querySelectorAll('.document-row')[i];
        if (row) {
          const nameInput = row.querySelector('input[name*="[fileName]"]');
          const urlInput = row.querySelector('input[type="hidden"]');
          const fileLink = row.querySelector('.file-link');
          if (nameInput) nameInput.value = d.fileName || '';
          if (urlInput) urlInput.value = d.fileUrl || '';
          if (fileLink && d.fileUrl) {
            fileLink.innerHTML = `<a href="${d.fileUrl}" target="_blank">View Current PDF</a>`;
          }
        }
      });
    }
  }

  // Load designations if projectCode exists to ensure the dropdown is populated
  if (doc.projectCode && typeof loadDesignationsForProject === 'function') {
    await loadDesignationsForProject(doc.projectCode);
  }

  const skip = new Set([
    '_id',
    '__v',
    'insuranceMembers',
    'createdAt',
    'updatedAt',
    'emailSentBy',
    'documents',
    'nominees',
  ]);
  for (const [k, v] of Object.entries(doc)) {
    if (skip.has(k)) continue;
    if (typeof v === 'object' && v !== null) continue;
    const str = v === undefined || v === null ? '' : String(v);
    form.querySelectorAll(`[name="${CSS.escape(k)}"]`).forEach((el) => {
      if (!el) return;
      if (el.tagName === 'SELECT') el.value = str;
      else if (el.type !== 'checkbox' && el.type !== 'radio') el.value = str;
    });
  }

  const container = document.getElementById('onboardingFormContainer');
  if (container) container.style.display = 'flex';
  window.scrollTo({ top: 0, behavior: 'smooth' });
  try {
    updateGeneratedCreds(true);
  } catch (_) { }
};

if (typeof document !== 'undefined' && !window.__nisgHrEditDocClick) {
  window.__nisgHrEditDocClick = true;
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-nisg-hr-edit]');
    if (!b || typeof window.nisgStartHREditOnboarding !== 'function') return;
    const mid = b.getAttribute('data-nisg-hr-edit');
    if (!mid) return;
    e.preventDefault();
    await window.nisgStartHREditOnboarding(mid);
  });
}


function escapeHtml(str) {
  return String(str || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}


function toggleForm(mode) {
  const form = document.getElementById("onboardingFormContainer");
  if (!form) return;

  if (form.style.display === "flex") {
    form.style.display = "none";
  } else {
    if (mode === true || mode === "create") {
      localStorage.removeItem("nisg_hr_edit_submission_id");
      if (typeof window !== "undefined") window.__nisgHrEditingPassword = "";
    }
    form.style.display = "flex";
  }
}

document.addEventListener("DOMContentLoaded", function () {

  let currentPage = window.location.pathname.split("/").pop();

  let links = document.querySelectorAll(".sidebar ul li a");

  links.forEach(function (link) {

    let linkPage = link.getAttribute("href");

    if (linkPage === currentPage) {
      link.classList.add("active");
    }

  });

});

//-- IGNORE --

function previewLetter() {

  document.getElementById("letterPreview").style.display = "block";

  document.getElementById("p_name").innerText =
    document.getElementById("name").value;

  document.getElementById("p_name2").innerText =
    document.getElementById("name").value;

  document.getElementById("p_address").innerText =
    document.getElementById("address").value;

  document.getElementById("p_email").innerText =
    document.getElementById("email").value;

  document.getElementById("p_mobile").innerText =
    document.getElementById("mobile").value;

  document.getElementById("p_position").innerText =
    document.getElementById("position").value;

  document.getElementById("p_joining").innerText =
    document.getElementById("joining").value;

  const today = new Date().toLocaleDateString();
  document.getElementById("todayDate").innerText = today;

}

//-- IGNORE --

function showPreview() {
  // Populate the letter with form data
  const form = document.getElementById('onboardingForm');
  const employeeName = form.employeeName.value;
  const dateOfJoining = form.dateOfJoining.value;
  const designation = form.designation.value;

  // Assuming other fields are not present, set defaults or empty
  const address = ''; // Not in form
  const email = ''; // Not in form
  const mobile = ''; // Not in form

  document.getElementById('p_name').innerText = employeeName;
  document.getElementById('p_name2').innerText = employeeName;
  document.getElementById('p_address').innerText = address;
  document.getElementById('p_email').innerText = email;
  document.getElementById('p_mobile').innerText = mobile;
  document.getElementById('p_position').innerText = designation;
  document.getElementById('p_joining').innerText = dateOfJoining;

  const today = new Date().toLocaleDateString();
  document.getElementById('todayDate').innerText = today;

  // Hide the form and show the letter
  document.querySelector('.dashboard').style.display = 'none';
  document.getElementById('letterPreview').style.display = 'block';

  // Add print and back buttons to the letter (top-right, hidden during print)
  const letterDiv = document.getElementById('letterPreview');
  if (!document.getElementById('previewButtons')) {
    const buttonsDiv = document.createElement('div');
    buttonsDiv.id = 'previewButtons';
    buttonsDiv.className = 'preview-actions';
    buttonsDiv.innerHTML = `
            <button class="btn btn-primary" onclick="window.print()">Print / Save as PDF</button>
            <button class="btn btn-cancel" onclick="hidePreview()">Back to Form</button>
        `;
    // Insert at top of the letter to keep it visible
    letterDiv.insertBefore(buttonsDiv, letterDiv.firstChild);
  }
}


function hidePreview() {
  document.querySelector('.dashboard').style.display = 'flex';
  document.getElementById('letterPreview').style.display = 'none';
}

// Functions to open popups
function openProjectForm() {
  const modal = document.getElementById('projectFormPopup');
  if (modal) {
    modal.style.display = 'flex';
  }
}

function openOfferForm() {
  const modal = document.getElementById('offerFormPopup');
  if (modal) {
    modal.style.display = 'flex';
  }
}

// Function to close popups
function closePopup(popupId) {
  const modal = document.getElementById(popupId);
  if (modal) {
    modal.style.display = 'none';
  }

  // If closing the Project Code popup, fully reset the form so old inputs
  // and generated output don't appear next time.
  if (popupId === 'projectCodePopup') {
    const form = document.getElementById('projectCodeForm');
    if (form) form.reset();

    // Explicitly clear fields too (some browsers / autofill can repopulate values
    // after reset, so we force-clear on close).
    const fieldIds = [
      'pcMinistryState',
      'pcClient',
      'pcProjectName',
      'pcBaseLocation',
      'pcCountry',
      'pcBillingState',
      'pcStartYear',
      'pcBuCode',
      'pcAccountManager',
      'pcReportingManager',
      'pcGeneratedCode',
    ];

    fieldIds.forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      if (el.tagName === 'SELECT') el.selectedIndex = 0;
      else el.value = '';
    });

    const out = document.getElementById('pcGeneratedCode');
    if (out) out.value = '';

    // Also clear any previously selected generated state in the UI
    // (inputs + dropdown already reset above).
  }
}

// Logout function
function logout() {
  localStorage.clear();
  window.location.href = "index.html";
}

// Utility: show temporary messages (works for name/password updates)
function showMessage(elementId, message, type) {
  const messageDiv = document.getElementById(elementId);
  if (!messageDiv) return;
  messageDiv.className = `alert alert-${type}`;
  messageDiv.textContent = message;

  setTimeout(() => {
    messageDiv.textContent = "";
    messageDiv.className = "";
  }, 4000);
}

function checkAuth() {
  // Onboarding employees use nisg_actor + mobile, not JWT — do not send them back to login
  if (localStorage.getItem("nisg_actor") === "employee") {
    return true;
  }

  const token = localStorage.getItem("token");
  const isSuperUser = localStorage.getItem("isSuperUser") === "true";

  if (!token) {
    window.location.href = "index.html";
    return false;
  }

  // Removed hardcoded admin redirect

  return true;
}

function setActiveMenu(section) {
  document.querySelectorAll('.sidebar-menu a[data-section]').forEach((link) => {
    link.classList.toggle('active', link.getAttribute('data-section') === section);
  });
}

let _profileSectionInitialized = false;

function initProfileSection() {
  if (_profileSectionInitialized) return;
  _profileSectionInitialized = true;

  const profilePicInput = document.getElementById("profilePicInput");
  if (profilePicInput) {
    profilePicInput.addEventListener("change", function (e) {
      const file = e.target.files[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = function (event) {
          const base64String = event.target.result;
          const displayProfilePic = document.getElementById("displayProfilePic");
          if (displayProfilePic) displayProfilePic.src = base64String;
          localStorage.setItem("profilePic", base64String);

          const sidebarImages = document.querySelectorAll(".admin-img");
          sidebarImages.forEach(img => img.src = base64String);

          showMessage("nameMessage", "Profile picture updated successfully!", "success");
        };
        reader.readAsDataURL(file);
      }
    });
  }

  const nameForm = document.getElementById("nameForm");
  if (nameForm) {
    nameForm.addEventListener("submit", async function (e) {
      e.preventDefault();
      const newName = document.getElementById("newName")?.value.trim();

      if (!newName) {
        showMessage("nameMessage", "Please enter a valid name", "error");
        return;
      }

      try {
        const token = localStorage.getItem("token");
        const response = await fetch(`${API_BASE}/auth/update-name`, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${token}`
          },
          body: JSON.stringify({ employeeName: newName })
        });

        const data = await response.json();
        if (response.ok) {
          localStorage.setItem("employeeName", newName);
          const displayName = document.getElementById("displayName");
          if (displayName) displayName.textContent = newName;
          showMessage("nameMessage", "Name updated successfully!", "success");

          const sidebarName = document.querySelector(".admin-name");
          if (sidebarName) sidebarName.textContent = newName;
        } else {
          showMessage("nameMessage", data.message || "Failed to update name", "error");
        }
      } catch (error) {
        console.error("Error updating name:", error);
        showMessage("nameMessage", "Error updating name. Please try again.", "error");
      }
    });
  }

  const passwordForm = document.getElementById("passwordForm");
  if (passwordForm) {
    passwordForm.addEventListener("submit", async function (e) {
      e.preventDefault();
      const currentPassword = document.getElementById("currentPassword")?.value;
      const newPassword = document.getElementById("newPassword")?.value;
      const confirmPassword = document.getElementById("confirmPassword")?.value;

      if (newPassword !== confirmPassword) {
        showMessage("passwordMessage", "New passwords do not match", "error");
        return;
      }

      if (newPassword.length < 6) {
        showMessage("passwordMessage", "Password must be at least 6 characters long", "error");
        return;
      }

      try {
        const token = localStorage.getItem("token");
        const response = await fetch(`${API_BASE}/auth/change-password`, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${token}`
          },
          body: JSON.stringify({ currentPassword, newPassword })
        });

        const data = await response.json();
        if (response.ok) {
          showMessage("passwordMessage", "Password changed successfully!", "success");
          passwordForm.reset();
        } else {
          showMessage("passwordMessage", data.message || "Failed to change password", "error");
        }
      } catch (error) {
        console.error("Error changing password:", error);
        showMessage("passwordMessage", "Error changing password. Please try again.", "error");
      }
    });
  }
}

function showSection(section) {
  const allSections = document.querySelectorAll('[data-section]');
  allSections.forEach((el) => {
    if (el.id) {
      el.style.display = el.id === `${section}Section` ? 'block' : 'none';
    }
  });

  setActiveMenu(section);

  if (section === 'profile') {
    loadProfileData();
    initProfileSection();
  }
}

function loadProfileData() {
  const employeeName = localStorage.getItem("employeeName") || "User";
  const email = localStorage.getItem("email") || "user@example.com";
  const profilePic = localStorage.getItem("profilePic");

  const displayName = document.getElementById("displayName");
  const displayEmail = document.getElementById("displayEmail");
  const displayProfilePic = document.getElementById("displayProfilePic");
  const newNameInput = document.getElementById("newName");

  if (displayName) displayName.textContent = employeeName;
  if (displayEmail) displayEmail.textContent = email;
  if (displayProfilePic && profilePic) displayProfilePic.src = profilePic;
  if (newNameInput) newNameInput.value = employeeName;

  // Update sidebar profile name + picture if available
  const sidebarName = document.querySelector('.admin-name');
  if (sidebarName) sidebarName.textContent = employeeName;
  const sidebarImgs = document.querySelectorAll('.admin-img');
  sidebarImgs.forEach((img) => {
    if (profilePic) img.src = profilePic;
  });
}

// Ensure auth & section selection works on every page that uses this script
document.addEventListener("DOMContentLoaded", function () {
  // Some pages (offer letter, onboarding) use this script
  if (checkAuth()) {
    // Determine default section to show (if specified via body data attribute)
    const defaultSection = document.body.dataset.defaultSection;
    if (defaultSection) {
      showSection(defaultSection);
    }
  }
});

// Function to generate offer letter from offer form
function generateOfferLetter() {
  const form = document.querySelector('#offerFormPopup form');
  if (!form) {
    alert('Form not found. Please try again.');
    return;
  }

  try {
    const employeeName = form.employeeName?.value || '';
    const employeeEmail = form.personalEmail?.value || ''; // note: corrected from employeeEmail
    const employeePhone = form.employeePhone?.value || '';
    const employeeAddress = form.employeeAddress?.value || '';
    const dateOfJoining = form.dateOfJoining?.value || '';

    // New fields:
    const dateOfLetter = form.dateOfLetter?.value || '';
    const noticePeriod = form.noticePeriod?.value || '1 Month';
    const insuranceBorneBy = form.insuranceBorneBy?.value || '';
    const gender = form.gender?.value || '';
    let workLocation = form.workLocation?.value || 'New Delhi';
    if (workLocation === 'Other') {
      workLocation = form.otherWorkLocation?.value || 'New Delhi';
    }
    const workType = form.workType?.value || 'Consultant';
    const probationPeriod = form.probationPeriod?.value || '';
    const termsAndConditions = form.termsAndConditions?.value || '';

    const projectNameRaw = form.projectName?.value || '';
    const projectName = projectNameRaw.split(' (')[0]; // Extract name before (code)
    form.projectName.value = projectName; // Update form value for payload

    // Populate the letter
    const setContent = (id, value) => {
      const el = document.getElementById(id);
      if (el) el.innerText = value;
    };

    setContent('p_name', employeeName);
    setContent('p_name2', employeeName);
    setContent('p_address', employeeAddress);
    setContent('p_email', employeeEmail);
    setContent('p_mobile', employeePhone);
    setContent('p_position', workType);
    setContent('p_probation', probationPeriod);
    setContent('p_project', projectName);
    setContent('p_location', workLocation);
    setContent('p_notice_period', noticePeriod);

    // Format dates to en-GB (e.g. 25/12/2026)
    setContent('p_joining', dateOfJoining ? new Date(dateOfJoining).toLocaleDateString('en-GB') : '');
    setContent('todayDate', dateOfLetter ? new Date(dateOfLetter).toLocaleDateString('en-GB') : new Date().toLocaleDateString('en-GB'));

    if (gender === 'Male') {
      setContent('p_salutation', 'Mr.');
    } else if (gender === 'Female') {
      setContent('p_salutation', 'Ms.');
    } else {
      setContent('p_salutation', '');
    }

    const extraTermsEl = document.getElementById('p_extra_terms');
    if (extraTermsEl) {
      if (termsAndConditions) {
        extraTermsEl.style.display = 'block';
        extraTermsEl.innerText = termsAndConditions;
      } else {
        extraTermsEl.style.display = 'none';
      }
    }

    if (dateOfJoining) {
      const joinDateObj = new Date(dateOfJoining);
      if (!isNaN(joinDateObj)) {
        joinDateObj.setFullYear(joinDateObj.getFullYear() + 1);
        joinDateObj.setDate(joinDateObj.getDate() - 1);
        setContent('p_endDate', joinDateObj.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }));
      }
    }

    // CTC calculation and injection
    const ctcInput = form.ctc?.value || 0;
    const ctc = parseFloat(ctcInput);
    if (!isNaN(ctc) && ctc > 0) {
      const annualCtc = Math.round(ctc);
      const monthlyCtc = Math.round(annualCtc / 12);

      const annualBasic = Math.round(annualCtc * 0.50);
      const monthlyBasic = Math.round(annualBasic / 12);

      const annualPf = Math.round(annualBasic * 0.12);
      const monthlyPf = Math.round(annualPf / 12);

      const annualGratuity = Math.round(annualBasic * 0.0481);
      const monthlyGratuity = Math.round(annualGratuity / 12);

      const annualAllowances = annualCtc - annualBasic - annualPf - annualGratuity;
      const monthlyAllowances = Math.round(annualAllowances / 12);

      const formatCurrency = (val) => val.toLocaleString('en-IN');

      const compensationHtml = `
              <p>Your Cost to Company (CTC) is <b>INR ${formatCurrency(annualCtc)}/- Per Annum</b>.</p>
              <table class="compensation-table" style="width: 100%; border-collapse: collapse; margin-top: 10px; margin-bottom: 20px; font-size: 14px;" border="1">
                <thead>
                  <tr style="background-color: #f2f2f2;">
                    <th style="padding: 8px; text-align: left;">S. No.</th>
                    <th style="padding: 8px; text-align: left;">Component</th>
                    <th style="padding: 8px; text-align: right;">Monthly (INR)</th>
                    <th style="padding: 8px; text-align: right;">Annual (INR)</th>
                    <th style="padding: 8px; text-align: left;">Comment</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td style="padding: 8px;">1</td>
                    <td style="padding: 8px;">Basic Pay</td>
                    <td style="padding: 8px; text-align: right;">${formatCurrency(monthlyBasic)}</td>
                    <td style="padding: 8px; text-align: right;">${formatCurrency(annualBasic)}</td>
                    <td style="padding: 8px;">50% of the CTC</td>
                  </tr>
                  <tr>
                    <td style="padding: 8px;">2</td>
                    <td style="padding: 8px;">Allowances</td>
                    <td style="padding: 8px; text-align: right;">${formatCurrency(monthlyAllowances)}</td>
                    <td style="padding: 8px; text-align: right;">${formatCurrency(annualAllowances)}</td>
                    <td style="padding: 8px;"></td>
                  </tr>
                  <tr>
                    <td style="padding: 8px;">3</td>
                    <td style="padding: 8px;">Employer’s contribution<br>to provident fund</td>
                    <td style="padding: 8px; text-align: right;">${formatCurrency(monthlyPf)}</td>
                    <td style="padding: 8px; text-align: right;">${formatCurrency(annualPf)}</td>
                    <td style="padding: 8px;">12% of Basic</td>
                  </tr>
                  <tr>
                    <td style="padding: 8px;">4</td>
                    <td style="padding: 8px;">Gratuity</td>
                    <td style="padding: 8px; text-align: right;">${formatCurrency(monthlyGratuity)}</td>
                    <td style="padding: 8px; text-align: right;">${formatCurrency(annualGratuity)}</td>
                    <td style="padding: 8px;">4.81% of Basic</td>
                  </tr>
                  ${insuranceBorneBy ? `
                  <tr>
                    <td style="padding: 8px;">5</td>
                    <td style="padding: 8px;">Medical Insurance</td>
                    <td style="padding: 8px; text-align: right;">-</td>
                    <td style="padding: 8px; text-align: right;">-</td>
                    <td style="padding: 8px;">Borne by ${insuranceBorneBy}</td>
                  </tr>` : ''}
                </tbody>
                <tfoot>
                  <tr style="font-weight: bold; background-color: #f9f9f9;">
                    <td colspan="2" style="padding: 8px; text-align: right;">Total</td>
                    <td style="padding: 8px; text-align: right;">${formatCurrency(monthlyCtc)}</td>
                    <td style="padding: 8px; text-align: right;">${formatCurrency(annualCtc)}</td>
                    <td style="padding: 8px;"></td>
                  </tr>
                </tfoot>
              </table>
            `;
      const compEl = document.getElementById('p_compensation');
      if (compEl) {
        compEl.innerHTML = compensationHtml;
      }
    } else {
      const compEl = document.getElementById('p_compensation');
      if (compEl) {
        compEl.innerHTML = '<p>Your Cost to Company (CTC) will be as per Annexure B.</p>';
      }
    }

    // SAVE TO BACKEND when preview is clicked
    const formData = new FormData(form);
    const payload = Object.fromEntries(formData.entries());

    if (payload.workLocation === 'Other' && payload.otherWorkLocation) {
      payload.workLocation = payload.otherWorkLocation;
    }

    // Save locally first for fallback
    saveOfferLocal({
      empName: employeeName,
      projectName: projectName,
      dateSent: new Date().toLocaleDateString(),
    });

    // Save to backend
    fetch(`${API_BASE}/offers`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
      .then(response => {
        if (response.ok) {
          // Reload offers table if we're on the offers page
          if (typeof loadOffersFromBackend === 'function') {
            loadOffersFromBackend();
          }
        }
      })
      .catch(error => {
        console.log("Saved locally (backend unavailable)");
      });

    // Close the popup first
    closePopup('offerFormPopup');

    // Then hide the dashboard and show the letter
    const dashboard = document.querySelector('.dashboard');
    if (dashboard) dashboard.style.display = 'none';

    const letterPreview = document.getElementById('letterPreview');
    if (letterPreview) letterPreview.style.display = 'block';

    // Add print and back buttons if not already present
    if (!document.getElementById('previewButtons')) {
      const buttonsDiv = document.createElement('div');
      buttonsDiv.id = 'previewButtons';
      buttonsDiv.style.textAlign = 'center';
      buttonsDiv.style.margin = '20px 0';
      buttonsDiv.innerHTML = `
                <button onclick="window.print()" style="margin-right: 10px; padding: 10px 20px;">Print / Save as PDF</button>
                <button onclick="exportOfferLetterToWord('letterPreview')" style="margin-right: 10px; padding: 10px 20px;">Download Word File</button>
                <button onclick="hidePreview()" style="padding: 10px 20px;">Back to Form</button>
            `;
      letterPreview?.appendChild(buttonsDiv);
    }
  } catch (error) {
    console.error('Error generating offer letter:', error);
    alert('Error generating offer letter. Please check the console for details.');
  }
}

function exportOfferLetterToWord(elementId, filename = 'Offer_Letter.doc') {
  var preHtml = "<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'><head><meta charset='utf-8'><title>Offer Letter</title></head><body>";
  var postHtml = "</body></html>";

  var element = document.getElementById(elementId);
  if (!element) return;

  // Create a clone to remove the buttons from the exported document
  var clone = element.cloneNode(true);
  var buttons = clone.querySelector('#previewButtons');
  if (buttons) {
    buttons.remove();
  }

  var html = preHtml + clone.innerHTML + postHtml;

  var blob = new Blob(['\\ufeff', html], {
    type: 'application/msword'
  });

  var downloadLink = document.createElement("a");
  document.body.appendChild(downloadLink);

  if (navigator.msSaveOrOpenBlob) {
    navigator.msSaveOrOpenBlob(blob, filename);
  } else {
    downloadLink.href = URL.createObjectURL(blob);
    downloadLink.download = filename;
    downloadLink.click();
    URL.revokeObjectURL(downloadLink.href);
  }
  document.body.removeChild(downloadLink);
}


document.addEventListener("DOMContentLoaded", function () {
  addMember(true); // first compulsory row
});

function addMember(isFirst = false) {

  let table = document.getElementById("insuranceTableBody");
  if (!table) return;

  let row = document.createElement("tr");
  const index = table.querySelectorAll("tr").length;

  row.innerHTML = `
<td><input type="text" name="insuranceMembers[${index}][name]" ${isFirst ? 'placeholder="Employee Name"' : ''}></td>

<td>
<select name="insuranceMembers[${index}][relation]" ${isFirst ? 'disabled' : ''}>
  ${isFirst
      ? `<option value="Self" selected>Self</option>`
      : `
        <option value="">Select</option>
        <option value="Spouse">Spouse</option>
        <option value="Child">Child</option>
            <option value="Father">Father</option>
            <option value="Mother">Mother</option>
            <option value="Fatherinlaw">Father-in-Law</option>
            <option value="Motherinlaw">Mother-in-Law</option>
      `
    }
</select>
</td>

<td>
<select name="insuranceMembers[${index}][gender]">
<option>Male</option>
<option>Female</option>
</select>
</td>

<td><input type="date" name="insuranceMembers[${index}][dob]"></td>

<td><input type="number" min="0" name="insuranceMembers[${index}][age]"></td>

<td>
${isFirst ? '' : '<button onclick="removeMember(this)">Remove</button>'}
</td>
`;

  table.appendChild(row);
}

function removeMember(btn) {
  btn.closest("tr").remove();
}


function goToProjects() {
  window.location.href = "projects.html";
}

function goToOffers() {
  window.location.href = "offers.html";
}

// Store data (temporary - later you connect backend)
let projects = JSON.parse(localStorage.getItem("projects")) || [];

let offers = JSON.parse(localStorage.getItem("offers")) || [];


// =======================
// 🟦 PROJECT CREATION
// =======================
// Persist project locally and update UI
function saveProjectLocal(payload) {
  // Normalize the payload so list page displays correctly
  const project = {
    _id: "proj_" + Date.now() + "_" + Math.random().toString(36).substr(2, 9),
    projectName: payload.projectName || "",
    projectCode: payload.projectCode || "",
    clientName: payload.clientName || "",
    hrSpoc: payload.hrSpoc || "",
    probationPeriod: payload.probationPeriod || "",
    duration: payload.duration || "",
    designation: payload.designation || "",
    jobResponsibilities: payload.jobResponsibilities || "",
    educationalQualificationRequired: payload.educationalQualificationRequired || "",
    relevantExperienceRequired: payload.relevantExperienceRequired || "",
    projectCompletionDate: payload.projectCompletionDate || "",
    employeeContractLastDate: payload.employeeContractLastDate || "",
    location: payload.location || "",
    departmentName: payload.departmentName || "",
    leaveType: payload.leaveType || "",
    accountManager: payload.accountManager || "",
    createdAt: new Date().toISOString(),
    createdDate: new Date().toLocaleDateString(),
    completionDate: payload.projectCompletionDate || "",
  };

  projects.push(project);
  localStorage.setItem("projects", JSON.stringify(projects));
  updateProjectAutocomplete();
  updateProjectTable();
}


// =======================
// 🟩 UPDATE PROJECT TABLE
// =======================
function updateProjectTable() {
  const tbody = document.querySelector("#projectTable tbody");
  if (!tbody) return;

  tbody.innerHTML = "";

  projects.forEach(p => {
    const row = `
      <tr>
        <td>${p.projectName || ""}</td>
        <td>${p.projectCode || ""}</td>
        <td>${p.createdDate || ""}</td>
        <td>${p.completionDate || ""}</td>
      </tr>
    `;
    tbody.innerHTML += row;
  });
}


// =======================
// 🟨 OFFER LETTER SEND
// =======================
// Save offer locally
function saveOfferLocal(offerData) {
  // Normalize the data for display
  const offer = {
    empName: offerData.empName || offerData.employeeName || "",
    projectName: offerData.projectName || "",
    dateSent: offerData.dateSent || new Date().toLocaleDateString(),
  };

  offers.push(offer);
  localStorage.setItem("offers", JSON.stringify(offers));
  updateOfferTable();
}

// Save offer
function sendOfferLetter() {
  const form = document.querySelector('#offerFormPopup form');
  if (!form) return;

  const payload = Object.fromEntries(new FormData(form).entries());
  const offer = {
    employeeName: payload.employeeName || "",
    projectName: payload.projectName || "",
    employeeEmail: payload.personalEmail || "",
    employeePhone: payload.employeePhone || "",
    employeeAddress: payload.employeeAddress || "",
    ctc: payload.ctc || "",
    dateOfLetter: payload.dateOfLetter || "",
    dateOfJoining: payload.dateOfJoining || "",
    noticePeriod: payload.noticePeriod || "",
    insuranceBorneBy: payload.insuranceBorneBy || "",
    gender: payload.gender || "",
    dateOfBirth: payload.dateOfBirth || "",
    workLocation: payload.workLocation || "",
    workType: payload.workType || "",
    termsAndConditions: payload.termsAndConditions || "",
    dateSent: new Date().toLocaleDateString(),
  };

  // Save for client-side display
  saveOfferLocal({
    empName: offer.employeeName,
    projectName: offer.projectName,
    dateSent: offer.dateSent,
  });

  // Persist to backend (non-blocking)
  fetch(`${API_BASE}/offers`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(offer),
  }).catch(() => { });

  alert("Offer Sent!");
}


// =======================
// 🟥 UPDATE OFFER TABLE
// =======================
function updateOfferTable() {
  const tbody = document.querySelector("#offerTable tbody");
  if (!tbody) return;

  tbody.innerHTML = "";

  offers.forEach(o => {
    const row = `
      <tr>
        <td>${o.empName}</td>
        <td>${o.projectName}</td>
        <td>${o.dateSent}</td>
      </tr>
    `;
    tbody.innerHTML += row;
  });
}

function updateProjectAutocomplete() {
  // If the offer project input is currently open, refresh suggestions for the current input
  const currentQuery = projectInput?.value?.trim();
  if (!currentQuery) return;
  renderProjectSuggestions(currentQuery, projectInput, suggestionsList, null);
}

// Autocomplete logic for offer project input
const projectInput = document.getElementById("offerProject");
const suggestionsList = document.getElementById("projectSuggestions");
let projectSuggestionTimeout;

// ── Global project codes cache (loaded once on page load in offerletter.html) ──
// _offerLetterProjects is populated by loadApprovedProjectCodesForOfferLetter()
// in offerletter.html. For pages that don't load it, we fetch once on demand.
let _projectCodesLoaded = false;
let _projectCodesPromise = null;

async function ensureProjectCodesLoaded() {
  // If already loaded by offerletter.html script, use that
  if (typeof _offerLetterProjects !== 'undefined' && _offerLetterProjects.length > 0) {
    _projectCodesLoaded = true;
    return _offerLetterProjects;
  }
  if (_projectCodesLoaded) {
    return (typeof _offerLetterProjects !== 'undefined') ? _offerLetterProjects : window._offerLetterProjects || [];
  }
  if (_projectCodesPromise) {
    return _projectCodesPromise;
  }

  _projectCodesPromise = (async () => {
    try {
      const res = await fetch(`${API_BASE}/project-codes`, { headers: getAuthHeaders() });
      const data = await res.json();
      if (data.success && Array.isArray(data.requests)) {
        if (typeof _offerLetterProjects !== 'undefined') {
          _offerLetterProjects.length = 0;
          data.requests.forEach(r => _offerLetterProjects.push(r));
        } else {
          window._offerLetterProjects = data.requests;
        }
        _projectCodesLoaded = true;
      }
    } catch (e) {
      console.error("Failed to load project codes for autocomplete", e);
    } finally {
      _projectCodesPromise = null;
    }
    return (typeof _offerLetterProjects !== 'undefined') ? _offerLetterProjects : window._offerLetterProjects || [];
  })();

  return _projectCodesPromise;
}

// ── Instant search from pre-loaded project codes (no API call per keystroke) ──
function searchProjectCodes(query) {
  let codes = [];
  if (typeof _offerLetterProjects !== 'undefined') codes = _offerLetterProjects;
  else if (typeof window._offerLetterProjects !== 'undefined') codes = window._offerLetterProjects;

  const q = query.trim().toLowerCase();
  if (!q) return [];

  return codes.filter(p => {
    const name = (p.projectName || p["Project Name"] || "").toLowerCase();
    const code = (p.generatedCode || p["Project Code"] || "").toLowerCase();
    const client = (p.client || p["Client Name"] || p["Client"] || "").toLowerCase();
    return name.includes(q) || code.includes(q) || client.includes(q);
  });
}

// ── Autofill offer letter fields from selected project code ──
function autofillOfferFromProjectCode(project) {
  const form = document.querySelector('#offerFormPopup form');
  if (!form) return;

  // Work Location autofill
  const workLocationSelect = form.querySelector('select[name="workLocation"]');
  if (workLocationSelect && !workLocationSelect.value) {
    const loc = (project.baseLocation || project["Base Location"] || "").toLowerCase();
    if (loc.includes("delhi")) workLocationSelect.value = "Delhi NCR";
    else if (loc.includes("hyderabad")) workLocationSelect.value = "Hyderabad";
    else if (loc) workLocationSelect.value = "Other";
  }

  // Probation period
  const probInput = form.querySelector('input[name="probationPeriod"]');
  if (probInput && !probInput.value) {
    // No probation data in project codes, leave blank
  }

  // Flash green border on autofilled fields
  [workLocationSelect].forEach(el => {
    if (!el || !el.value) return;
    el.style.borderColor = "#28a745";
    setTimeout(() => el.style.borderColor = "", 1500);
  });
}

// ── Autofill interview form fields from selected project code ──
function autofillInterviewFromProjectCode(project) {
  window._selectedInterviewProject = project; // Store for access during form submission
  const clientInput = document.getElementById("clientName");

  if (clientInput && !clientInput.value) {
    clientInput.value = project.client || project["Client Name"] || project["Client"] || "";
    if (clientInput.value) {
      clientInput.style.borderColor = "#28a745";
      setTimeout(() => clientInput.style.borderColor = "", 1500);
    }
  }

  // Show project code in brackets next to project name
  const projectNameInput = document.getElementById("projectName");
  const projectCodeInput = document.getElementById("interviewProjectCode");
  const code = project.generatedCode || project["Project Code"] || "";
  const name = project.projectName || project["Project Name"] || "";
  if (projectNameInput && code) {
    projectNameInput.value = `${name} (${code})`;
  }
  // Hide the separate project code field since it's now shown inline
  if (projectCodeInput) {
    projectCodeInput.value = code;
    const codeLabel = projectCodeInput.previousElementSibling;
    if (codeLabel && codeLabel.tagName === "LABEL") {
      codeLabel.style.display = "none";
    }
    projectCodeInput.style.display = "none";
  }

  // Load designations into all candidate dropdowns
  const resolvedCode = code || project.projectCode || "";
  if (resolvedCode) {
    loadInterviewDesignations(resolvedCode, name || project.projectName || "");
    // Ensure the hidden code field is up to date
    if (projectCodeInput) projectCodeInput.value = resolvedCode;
  } else {
    // If no code from project codes list, try to fetch the project from /api/projects
    if (name) {
      fetchProjectSuggestionsFromApi(name).then(items => {
        if (items && items.length > 0) {
          const match = items.find(p => (p.projectName || '').toLowerCase() === name.toLowerCase()) || items[0];
          if (match && typeof loadInterviewDesignations === 'function') {
            loadInterviewDesignations(match.projectCode || "", match.projectName || "");
            const projectCodeInput2 = document.getElementById('interviewProjectCode');
            if (projectCodeInput2) projectCodeInput2.value = match.projectCode || "";
          }
        }
      });
    }
  }
}


async function loadInterviewDesignations(projectCode, projectName = "") {
  try {
    const codePath = projectCode ? encodeURIComponent(projectCode) : "unknown";
    const url = `${API_BASE}/designations/${codePath}${projectName ? `?name=${encodeURIComponent(projectName)}` : ''}`;
    const res = await fetch(url);
    const json = await res.json();
    const designations = (json.success && Array.isArray(json.designations)) ? json.designations : [];
    window._interviewDesignations = designations;
    window._designationRequirements = json.requirementsByDesignation || {};


    // Populate all existing candidate designation dropdowns
    updateCandidateDesignationDropdowns();

    console.log("[Interview] Loaded designations for", projectCode, ":", designations);
  } catch (err) {
    console.warn("Could not load designations:", err);
  }
}



// ── Autofill onboarding form fields from selected project code ──
function autofillOnboardingProjectDetails(project) {
  if (!project) return;
  const fields = [
    { id: 'obClient', key: 'client', fallbackKey: 'clientName' },
    { id: 'obMinistryState', key: 'ministryState', fallbackKey: 'Ministry/State' },
    { id: 'obBaseLocation', key: 'baseLocation', fallbackKey: 'location' },
    { id: 'obBillingState', key: 'billingState', fallbackKey: 'Billing State' },
    { id: 'obBuCode', key: 'buCode', fallbackKey: 'BU Code' },
    { id: 'obAccountManager', key: 'accountManager', fallbackKey: 'hrSpoc' }, // mapping project hrSpoc to account manager for fallback
    { id: 'obReportingManager', key: 'reportingManager', fallbackKey: 'Reporting Manager' },
    { id: 'obStartYear', key: 'startYear', fallbackKey: 'startDate' }
  ];

  let flashed = false;
  fields.forEach(field => {
    const el = document.getElementById(field.id);
    if (el) {
      const val = project[field.key] || project[field.fallbackKey] || project[field.key.toLowerCase()] || "";
      el.value = val;
      if (val) {
        el.style.borderColor = "#28a745";
        setTimeout(() => el.style.borderColor = "", 1500);
        flashed = true;
      }
    }
  });

  if (typeof fetchHiredCandidates === 'function') {
    // After project details are autofilled, fetch hired candidates
    fetchHiredCandidates(
      document.getElementById('onboardingProjectCode')?.value,
      document.getElementById('onboardingProjectName')?.value
    );
  }
}



async function renderProjectSuggestions(query, inputElement, suggestionsElement, codeElement) {
  if (!suggestionsElement) return;

  suggestionsElement.innerHTML = '';
  const q = query.trim();
  if (!q) {
    suggestionsElement.style.display = 'none';
    return;
  }

  // Ensure project codes are loaded before searching
  await ensureProjectCodesLoaded();

  // Instant search from pre-loaded project codes
  const projectCodeItems = searchProjectCodes(q);

  // Also search from /api/projects (onboarded projects) as fallback
  // but show project codes results INSTANTLY first
  if (projectCodeItems.length > 0) {
    suggestionsElement.innerHTML = '';

    projectCodeItems.forEach(p => {
      const name = p.projectName || p["Project Name"] || "";
      const code = p.generatedCode || p["Project Code"] || "";
      const client = p.client || p["Client Name"] || p["Client"] || "";
      const displayText = code ? `${name} [${code}] — ${client}` : name;

      const div = document.createElement('div');
      div.className = 'suggestion-item';
      div.innerHTML = `
        <span class="suggestion-name">${escapeHtml(name)}</span>
        <span class="suggestion-code" style="font-size:11px;color:#006db7;font-weight:700;">${escapeHtml(code)} ${client ? '· ' + escapeHtml(client) : ''}</span>
      `;
      div.addEventListener('click', function () {
        if (inputElement) inputElement.value = name;
        if (codeElement) codeElement.value = code;

        // Autofill based on which form we're in
        if (inputElement && inputElement.id === 'offerProject') {
          autofillOfferFromProjectCode(p);
        }
        if (inputElement && inputElement.id === 'projectName') {
          autofillInterviewFromProjectCode(p);
        }

        // For onboarding, load designations
        if (codeElement && codeElement.id === 'onboardingProjectCode') {
          if (typeof loadDesignationsForProject === 'function') loadDesignationsForProject(code);
          autofillOnboardingProjectDetails(p);
          if (typeof autofillOnboardingFromOffer === 'function') autofillOnboardingFromOffer(name);
        }

        // Flash green on filled field
        if (inputElement) {
          inputElement.style.borderColor = "#28a745";
          setTimeout(() => inputElement.style.borderColor = "", 1500);
        }
        if (codeElement && codeElement.value) {
          codeElement.style.borderColor = "#28a745";
          setTimeout(() => codeElement.style.borderColor = "", 1500);
        }

        suggestionsElement.style.display = 'none';
      });
      suggestionsElement.appendChild(div);
    });

    suggestionsElement.style.display = 'block';
    return; // Done — no need for slow API call
  }

  // Fallback: if no project code matches, try /api/projects (onboarded projects)
  suggestionsElement.innerHTML = '<div style="opacity:0.7; cursor:default; padding:10px;">Searching…</div>';
  suggestionsElement.style.display = 'block';

  fetchProjectSuggestionsFromApi(q).then(async (items) => {
    suggestionsElement.innerHTML = '';

    if (!items || items.length === 0) {
      const div = document.createElement('div');
      div.textContent = 'No matching projects found';
      div.style.opacity = '0.7';
      div.style.cursor = 'default';
      div.style.padding = '10px';
      suggestionsElement.appendChild(div);
    } else {
      items.forEach(p => {
        const displayText = p.projectCode ? `${p.projectName} (${p.projectCode})` : p.projectName;
        const div = document.createElement('div');
        div.className = 'suggestion-item';
        div.innerHTML = `<span class="suggestion-name">${escapeHtml(p.projectName)}</span>
          <span class="suggestion-code" style="font-size:11px;color:#006db7;">${escapeHtml(p.projectCode || '')}</span>`;
        div.addEventListener('click', function () {
          if (inputElement) inputElement.value = p.projectName;
          if (codeElement) codeElement.value = p.projectCode || '';
          if (inputElement && inputElement.id === 'projectName') {
            const clientEl = document.getElementById('clientName');
            if (clientEl && p.clientName) clientEl.value = p.clientName;
            // Load designations from the Projects database for interview form
            const pCode = p.projectCode || '';
            const projectNameInput = document.getElementById('projectName');
            const projectCodeInput = document.getElementById('interviewProjectCode');
            if (projectNameInput && pCode) projectNameInput.value = pCode ? `${p.projectName} (${pCode})` : p.projectName;
            if (projectCodeInput) projectCodeInput.value = pCode;
            if (typeof loadInterviewDesignations === 'function') {
              loadInterviewDesignations(pCode, p.projectName || "");
            }
          }
          // For onboarding, load designations

          if (codeElement && codeElement.id === 'onboardingProjectCode') {
            if (typeof loadDesignationsForProject === 'function') loadDesignationsForProject(p.projectCode);
            autofillOnboardingProjectDetails(p);
            if (typeof autofillOnboardingFromOffer === 'function') autofillOnboardingFromOffer(p.projectName);
          }
          if (!codeElement && inputElement && inputElement.id === 'offerProject') {
            if (typeof autofillOfferFormFromOffer === 'function') autofillOfferFormFromOffer(p.projectName);
          }
          suggestionsElement.style.display = 'none';
        });
        suggestionsElement.appendChild(div);
      });
    }
    
    suggestionsElement.style.display = 'block';
  });
}

// Original API-based fetch (kept as fallback for onboarded projects)
async function fetchProjectSuggestionsFromApi(query) {
  const q = query.trim();
  if (!q) return [];

  try {
    const res = await fetch(`${API_BASE}/projects?q=${encodeURIComponent(q)}`)
    if (!res.ok) throw new Error('Not ok');
    const json = await res.json();
    if (json && Array.isArray(json.items)) {
      return json.items;
    }
  } catch (_) { }

  // Fallback to local storage
  return (typeof projects !== 'undefined' ? projects : [])
    .filter(p => p.projectName && p.projectName.toLowerCase().includes(q.toLowerCase()));
}

if (projectInput && suggestionsList) {
  // Load project codes eagerly when page loads
  ensureProjectCodesLoaded();

  projectInput.addEventListener('input', function () {
    clearTimeout(projectSuggestionTimeout);
    const value = this.value;
    projectSuggestionTimeout = setTimeout(() => {
      renderProjectSuggestions(value, projectInput, suggestionsList, null);
    }, 100); // faster than before (was 200ms)
  });

  projectInput.addEventListener('focus', function () {
    if (this.value.trim().length > 0) {
      renderProjectSuggestions(this.value, projectInput, suggestionsList, null);
    }
  });

  document.addEventListener('click', function (e) {
    if (!projectInput.contains(e.target) && !suggestionsList.contains(e.target)) {
      suggestionsList.style.display = 'none';
    }
  });
}

// Autocomplete logic for interview project input
const interviewProjectInput = document.getElementById("projectName");
const interviewSuggestionsList = document.getElementById("interviewProjectSuggestions");
const interviewProjectCodeInput = document.getElementById("interviewProjectCode");
let interviewSuggestionTimeout;

// Replaced renderShortlistedApplicantSuggestions with fetchShortlistedByName below

if (interviewProjectInput && interviewSuggestionsList) {
  // Load project codes eagerly
  ensureProjectCodesLoaded();

  interviewProjectInput.addEventListener('input', function () {
    clearTimeout(interviewSuggestionTimeout);
    const value = this.value;
    interviewSuggestionTimeout = setTimeout(() => {
      renderProjectSuggestions(value, interviewProjectInput, interviewSuggestionsList, interviewProjectCodeInput);
    }, 100); // faster debounce
  });

  interviewProjectInput.addEventListener('focus', function () {
    if (this.value.trim().length > 0) {
      renderProjectSuggestions(this.value, interviewProjectInput, interviewSuggestionsList, interviewProjectCodeInput);
    }
  });

  document.addEventListener('click', function (e) {
    if (!interviewProjectInput.contains(e.target) && !interviewSuggestionsList.contains(e.target)) {
      interviewSuggestionsList.style.display = 'none';
    }
  });
}

// Autocomplete logic for onboarding project input
const onboardingProjectInput = document.getElementById("onboardingProjectName");
const onboardingSuggestionsList = document.getElementById("onboardingProjectSuggestions");
const onboardingProjectCodeInput = document.getElementById("onboardingProjectCode");
let onboardingSuggestionTimeout;
const onboardingProjectCodeSuggestions = document.getElementById("onboardingProjectCodeSuggestions");
let onboardingCodeSuggestionTimeout;

if (onboardingProjectInput && onboardingSuggestionsList) {
  ensureProjectCodesLoaded();
  onboardingProjectInput.addEventListener('input', function () {
    // Debounce requests
    clearTimeout(onboardingSuggestionTimeout);
    const value = this.value;
    onboardingSuggestionTimeout = setTimeout(() => {
      renderProjectSuggestions(value, onboardingProjectInput, onboardingSuggestionsList, onboardingProjectCodeInput);
    }, 200);
  });

  onboardingProjectInput.addEventListener('focus', function () {
    if (this.value.trim().length > 0) {
      renderProjectSuggestions(this.value, onboardingProjectInput, onboardingSuggestionsList, onboardingProjectCodeInput);
    }
  });

  // Hide suggestions when clicking outside
  document.addEventListener('click', function (e) {
    if (!onboardingProjectInput.contains(e.target) && !onboardingSuggestionsList.contains(e.target)) {
      onboardingSuggestionsList.style.display = 'none';
    }
  });
}

// Autocomplete logic for onboarding project code input (separate from project name).
if (onboardingProjectCodeInput && onboardingProjectCodeSuggestions) {
  onboardingProjectCodeInput.addEventListener('input', function () {
    clearTimeout(onboardingCodeSuggestionTimeout);
    const value = this.value;

    onboardingCodeSuggestionTimeout = setTimeout(async () => {
      const q = String(value || '').trim();
      if (!q) {
        onboardingProjectCodeSuggestions.style.display = 'none';
        onboardingProjectCodeSuggestions.innerHTML = '';
        return;
      }

      // Ensure project codes are loaded before searching
      await ensureProjectCodesLoaded();

      // Use searchProjectCodes (from /api/project-codes) which has all fields
      // instead of fetchProjectSuggestionsFromApi (from /api/projects) which is missing fields
      const projectCodeItems = searchProjectCodes(q);

      onboardingProjectCodeSuggestions.innerHTML = '';

      if (!projectCodeItems || projectCodeItems.length === 0) {
        const div = document.createElement('div');
        div.textContent = 'No matching project codes found';
        div.style.opacity = '0.7';
        div.style.cursor = 'default';
        div.style.padding = '10px';
        onboardingProjectCodeSuggestions.appendChild(div);
        onboardingProjectCodeSuggestions.style.display = 'block';
        return;
      }

      projectCodeItems.forEach((p) => {
        const name = p.projectName || p["Project Name"] || "";
        const code = p.generatedCode || p["Project Code"] || "";
        const client = p.client || p["Client Name"] || p["Client"] || "";

        const div = document.createElement('div');
        div.className = 'suggestion-item';
        div.innerHTML = `
          <span class="suggestion-name">${escapeHtml(name)}</span>
          <span class="suggestion-code" style="font-size:11px;color:#006db7;font-weight:700;">${escapeHtml(code)} ${client ? '· ' + escapeHtml(client) : ''}</span>
        `;

        div.addEventListener('click', function () {
          onboardingProjectCodeInput.value = code;
          if (onboardingProjectInput) onboardingProjectInput.value = name;

          if (code && typeof loadDesignationsForProject === 'function') loadDesignationsForProject(code);
          autofillOnboardingProjectDetails(p);
          if (typeof autofillOnboardingFromOffer === 'function') autofillOnboardingFromOffer(name);

          onboardingProjectCodeSuggestions.style.display = 'none';
        });

        onboardingProjectCodeSuggestions.appendChild(div);
      });
      onboardingProjectCodeSuggestions.style.display = 'block';
    }, 200);
  });

  // Hide suggestions when clicking outside
  document.addEventListener('click', function (e) {
    const wrapper = onboardingProjectCodeSuggestions.closest('.autocomplete');
    const clickedInside = wrapper ? wrapper.contains(e.target) : false;
    if (!clickedInside) onboardingProjectCodeSuggestions.style.display = 'none';
  });
}

// Event listener for project code change to load designations
if (onboardingProjectCodeInput) {
  onboardingProjectCodeInput.addEventListener('change', function () {
    const projectCode = this.value.trim();
    if (projectCode) {
      loadDesignationsForProject(projectCode);
      const projectName = document.getElementById('onboardingProjectName')?.value?.trim();
      if (projectName) autofillOnboardingFromOffer(projectName);
    } else {
      // Clear designation select
      const designationSelect = document.getElementById('employeeDesignation');
      if (designationSelect) {
        designationSelect.innerHTML = '<option value="">Select Designation</option>';
      }
      // Clear employee select
      const employeeSelect = document.getElementById('employeeName');
      if (employeeSelect) {
        employeeSelect.innerHTML = '<option value="">Select Employee</option>';
      }
    }
  });
}

// Global to store current project's designation details for auto-filling requirements
let currentDesignationDetails = [];

function populateHrSpocDropdown(hrSpocStr) {
  const dropdownContainer = document.getElementById('hrSpocDropdownContainer');
  const autocompleteContainer = document.getElementById('hrSpocAutocompleteContainer');
  const hrSpocSelect = document.getElementById('hrSpocSelect');
  const hrSpocInput = document.getElementById('hrSpocInput');

  if (!dropdownContainer || !hrSpocSelect || !hrSpocInput) return;

  // Split by comma or semicolon
  const spocs = (hrSpocStr || "").split(/[,;]/).map(s => s.trim()).filter(Boolean);

  if (spocs.length > 1) {
    // Multiple SPOCs: show dropdown
    hrSpocSelect.innerHTML = '<option value="">Select HR Spoc</option>';
    spocs.forEach(s => {
      // Find user details if s is an email
      const user = (hrUsersList || []).find(u => u.email === s);
      const display = user ? `${user.name} (${user.email})` : s;
      const opt = document.createElement('option');
      opt.value = display;
      opt.textContent = display;
      hrSpocSelect.appendChild(opt);
    });
    dropdownContainer.style.display = 'block';
  } else {
    // Single or no SPOC: fill input and hide dropdown
    dropdownContainer.style.display = 'none';
    if (spocs.length === 1) {
      const s = spocs[0];
      const user = (hrUsersList || []).find(u => u.email === s);
      hrSpocInput.value = user ? `${user.name} (${user.email})` : s;
    }
  }
}

// Function to load designations when project is selected
async function loadDesignationsForProject(projectCode) {
  if (!projectCode) return;
  const designationSelect = document.getElementById('employeeDesignation');
  if (!designationSelect) return;

  designationSelect.innerHTML = '<option value="">Loading...</option>';

  // Clear employee select
  const employeeSelect = document.getElementById('employeeName');
  if (employeeSelect) {
    employeeSelect.innerHTML = '<option value="">Select Employee</option>';
  }

  try {
    const res = await fetch(`${API_BASE}/designations/${encodeURIComponent(projectCode)}`)
    if (!res.ok) throw new Error(`status ${res.status}`);

    const json = await res.json();
    if (json.success && Array.isArray(json.designations)) {
      designationSelect.innerHTML = '<option value="">Select Designation</option>';
      currentDesignationDetails = json.designationDetails || []; // Store for auto-fill
      json.designations.forEach(d => {
        const option = document.createElement('option');
        option.value = d;
        option.textContent = d;
        designationSelect.appendChild(option);
      });
      // Handle HR SPOC
      populateHrSpocDropdown(json.hrSpoc);
    } else {
      designationSelect.innerHTML = '<option value="">No designations found</option>';
    }
  } catch (err) {
    // Try fallback to localhost in case this is running from file:// or a proxy has different base path
    try {
      const res = await fetch(`${API_BASE}/projects/designations/${encodeURIComponent(projectCode)}`)
      if (!res.ok) throw new Error(`status ${res.status}`);

      const json = await res.json();
      if (json.success && Array.isArray(json.designations)) {
        designationSelect.innerHTML = '<option value="">Select Designation</option>';
        currentDesignationDetails = json.designationDetails || []; // Store for auto-fill
        json.designations.forEach(d => {
          const option = document.createElement('option');
          option.value = d;
          option.textContent = d;
          designationSelect.appendChild(option);
        });
        // Handle HR SPOC
        populateHrSpocDropdown(json.hrSpoc);
      } else {
        designationSelect.innerHTML = '<option value="">No designations found</option>';
      }
    } catch (err2) {
      designationSelect.innerHTML = '<option value="">No designations found</option>';
      console.warn('Failed to load designations:', err2);
    }
  }
}

// Function to load employee names when designation is selected
async function loadEmployeeNamesForDesignation(projectName, designation) {
  if (!projectName || !designation) return;
  const employeeSelect = document.getElementById('employeeName');
  if (!employeeSelect) return;

  employeeSelect.innerHTML = '<option value="">Loading...</option>';

  try {
    const res = await fetch(`${API_BASE}/onboardings/employee-names?projectName=${encodeURIComponent(projectName)}&employeeDesignation=${encodeURIComponent(designation)}`);
    if (!res.ok) throw new Error('Network response not ok');
    const json = await res.json();
    if (json.success && Array.isArray(json.employeeNames)) {
      employeeSelect.innerHTML = '<option value="">Select Employee</option>';
      json.employeeNames.forEach(name => {
        const option = document.createElement('option');
        option.value = name;
        option.textContent = name;
        employeeSelect.appendChild(option);
      });
    } else {
      employeeSelect.innerHTML = '<option value="">No employees found</option>';
    }
  } catch (err) {
    // Try fallback to localhost in case this is running from file:// or a proxy has different base path
    try {
      const res = await fetch(`${API_BASE}/onboardings/employee-names?projectName=${encodeURIComponent(projectName)}&employeeDesignation=${encodeURIComponent(designation)}`);
      if (!res.ok) throw new Error('Network response not ok');
      const json = await res.json();
      if (json.success && Array.isArray(json.employeeNames)) {
        employeeSelect.innerHTML = '<option value="">Select Employee</option>';
        json.employeeNames.forEach(name => {
          const option = document.createElement('option');
          option.value = name;
          option.textContent = name;
          employeeSelect.appendChild(option);
        });
      } else {
        employeeSelect.innerHTML = '<option value="">No employees found</option>';
      }
    } catch (err2) {
      employeeSelect.innerHTML = '<option value="">Error loading employees</option>';
      console.warn('Failed to load employee names:', err2);
    }
  }
}

// Event listener for designation change
const employeeDesignationSelect = document.getElementById('employeeDesignation');
if (employeeDesignationSelect) {
  employeeDesignationSelect.addEventListener('change', function () {
    const designation = this.value;
    const projectName = document.getElementById('onboardingProjectName')?.value;

    // Auto-fill requirements based on selected designation
    const details = currentDesignationDetails.find(d => d.name === designation);
    if (details) {
      const qualInput = document.getElementById('educationQualRequired');
      const expInput = document.getElementById('relevantExpRequired');
      const workLocInput = document.querySelector('input[name="workLocation"]');

      if (qualInput) qualInput.value = details.qualification || "";
      if (expInput) expInput.value = details.experience || "";
      if (workLocInput) workLocInput.value = details.workLocation || "";
    }

    if (designation && projectName) {
      loadEmployeeNamesForDesignation(projectName, designation);
    } else {
      // Clear employee select
      const employeeSelect = document.getElementById('employeeName');
      if (employeeSelect) {
        employeeSelect.innerHTML = '<option value="">Select Employee</option>';
      }
    }
  });
}

// Function to load designations when project is selected


// Function to load employee names when designation is selected
async function loadBackendProjects() {
  try {
    const res = await fetch(`${API_BASE}/projects`, { headers: getAuthHeaders() })
    if (!res.ok) throw new Error("Network response not OK");
    const json = await res.json();

    if (json && Array.isArray(json.items)) {
      projects = json.items;
      localStorage.setItem("projects", JSON.stringify(projects));
    }
  } catch (err) {
    // Try localhost direct if relative failed (file:// or proxy mismatch)
    try {
      const res = await fetch(`${API_BASE}/projects`, { headers: getAuthHeaders() })
      if (!res.ok) throw new Error("Network response not OK");
      const json = await res.json();

      if (json && Array.isArray(json.items)) {
        projects = json.items;
        localStorage.setItem("projects", JSON.stringify(projects));
      }
    } catch (err2) {
      // backend unreachable; keep local data
    }
  }
}

async function loadBackendOffers() {
  try {
    const res = await fetch(`${API_BASE}/offers`, { headers: getAuthHeaders() })
    if (!res.ok) throw new Error("Network response not OK");
    const json = await res.json();

    if (json && Array.isArray(json.items)) {
      offers = json.items.map((o) => ({
        empName: o.employeeName || o.empName || "",
        projectName: o.projectName || "",
        dateSent: o.createdAt ? new Date(o.createdAt).toLocaleDateString() : new Date().toLocaleDateString(),
      }));
      localStorage.setItem("offers", JSON.stringify(offers));
    }
  } catch (err) {
    // backend unreachable; keep local data
  }
}

window.onload = async function () {
  await loadBackendProjects();
  await loadBackendOffers();
  updateProjectAutocomplete();
  updateProjectTable();
  updateOfferTable();

};

function addRow() {
  const container = document.getElementById("designationContainer");
  const resourceCount = container.querySelectorAll(".resource-block").length + 1;

  const div = document.createElement("div");
  div.classList.add("resource-block");

  div.innerHTML = `
    <div class="resource-header">
      <span class="resource-title">Project Role #${resourceCount}</span>
      <button type="button" class="remove-btn" onclick="removeRow(this)" style="width: 24px; height: 24px; padding: 0; display: flex; align-items: center; justify-content: center; font-size: 16px; border-radius: 4px;">-</button>
    </div>

    <div class="designation-row" style="display:flex; gap:8px; align-items:center; margin-bottom:15px;">
      <div style="flex:1;">
        <label style="font-size: 12px; margin-top:0;">Designation</label>
        <input type="text" name="designation[]" placeholder="e.g. Project Manager">
      </div>
      <div style="flex:1;">
        <label style="font-size: 12px; margin-top:0;">Job Responsibilities</label>
        <div style="display:flex; gap:5px; align-items: center;">
          <input type="text" name="jobResponsibilities[]" placeholder="Job Responsibilities"
            style="flex:1; cursor:pointer;" readonly onclick="viewResourceField(this, 'Job Responsibilities')">
          <button type="button" onclick="viewResourceField(this, 'Job Responsibilities')"
            style="background:#17a2b8;color:#fff;border:none;border-radius:4px;padding:2px 8px;font-size:11px;cursor:pointer;white-space:nowrap; height: 28px;">👁</button>
        </div>
      </div>
    </div>

    <div class="resource-grid">
      <div class="resource-field-group">
        <label>Educational Qualification Required</label>
        <div style="display:flex; gap:5px; align-items: center;">
          <input type="text" name="educationalQualificationRequired[]" placeholder="e.g. B.Tech / MBA"
            style="flex:1; cursor:pointer;" readonly onclick="viewResourceField(this, 'Educational Qualification')">
          <button type="button" onclick="viewResourceField(this, 'Educational Qualification')"
            style="background:#17a2b8;color:#fff;border:none;border-radius:4px;padding:2px 8px;font-size:11px;cursor:pointer;white-space:nowrap; height: 28px;">👁</button>
        </div>
      </div>
      <div class="resource-field-group">
        <label>Relevant Experience Required</label>
        <div style="display:flex; gap:5px; align-items: center;">
          <input type="text" name="relevantExperienceRequired[]" placeholder="e.g. 5+ Years"
            style="flex:1; cursor:pointer;" readonly onclick="viewResourceField(this, 'Relevant Experience')">
          <button type="button" onclick="viewResourceField(this, 'Relevant Experience')"
            style="background:#17a2b8;color:#fff;border:none;border-radius:4px;padding:2px 8px;font-size:11px;cursor:pointer;white-space:nowrap; height: 28px;">👁</button>
        </div>
      </div>
      <div class="resource-field-group">
        <label>Work Location</label>
        <div style="display:flex; gap:5px; align-items: center;">
          <input type="text" name="designationWorkLocation[]" placeholder="e.g. Hyderabad / Delhi"
            style="flex:1; border:1px solid #ccc; border-radius:4px; padding:6px 10px; font-size:13px;">
        </div>
      </div>
    </div>
  `;

  container.appendChild(div);
  toggleRemoveButtons();
}

function removeRow(button) {
  const block = button.closest(".resource-block");
  if (block) {
    block.remove();
    toggleRemoveButtons();
  }
}

function toggleRemoveButtons() {
  const blocks = document.querySelectorAll(".resource-block");

  blocks.forEach((block, index) => {
    const btn = block.querySelector(".remove-btn");
    const title = block.querySelector(".resource-title");

    if (title) title.textContent = `Resource #${index + 1}`;

    if (index === 0) {
      btn.style.display = "none";
    } else {
      btn.style.display = "flex";
    }
  });
}



/* =======================
   Project Code Generation
   ======================= */
function openProjectCodePopup() {
  const popup = document.getElementById("projectCodePopup");
  if (popup) popup.style.display = "flex";
  try { if (window.parent && window.parent !== window) window.parent.postMessage({ type: 'offerPopupOpened', popup: 'projectCode' }, '*'); } catch (e) { }
  // Refresh code preview if user comes back later.
  generateProjectCodeFromForm();
}

// Initialise the project-code popup: attach real-time code-preview listeners.
// Called on DOMContentLoaded — safe to call on pages that don't have the popup.
function initProjectCodePopup() {
  const form = document.getElementById("projectCodeForm");
  if (!form) return; // Not on a page that has the popup — nothing to do.

  const ids = [
    "pcMinistryState", "pcClient", "pcProjectShortForm", "pcProjectName",
    "pcBaseLocation", "pcCountry", "pcBillingState", "startYear", "pcBUCode"
  ];
  ids.forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener("input", generateProjectCodeFromForm);
    el.addEventListener("change", generateProjectCodeFromForm);
  });

  // Trigger an initial preview in case the form already has values.
  generateProjectCodeFromForm();
}

// Hook listeners once page loads (only runs on pages that include the popup).
document.addEventListener("DOMContentLoaded", function () {
  initProjectCodePopup();
  const form = document.getElementById("projectCodeForm");
  if (!form) return;

  const ids = [
    "pcBaseLocation",
    "pcCountry",
    "pcBillingState",
    "startYear",
    "pcBUCode"
  ];

  ids.forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener("input", generateProjectCodeFromForm);
    el.addEventListener("change", generateProjectCodeFromForm);
  });
});



const _interviewFormEl = document.getElementById("interviewForm");
if (_interviewFormEl) {
  _interviewFormEl.addEventListener("submit", async function (e) {
    e.preventDefault();

    // ── Collect header fields (fix: clientName maps to department) ──
    const projectName = document.getElementById("projectName")?.value?.trim() || "";
    // Ensure we fetch designations if they haven't been fetched yet
    if (projectName) {
      await loadInterviewDesignations();
    }
    const projectCode = document.getElementById("interviewProjectCode")?.value?.trim() || "";
    const department = document.getElementById("clientName")?.value?.trim()
      || document.getElementById("department")?.value?.trim() || "";
    const venue = document.getElementById("venue")?.value?.trim() || "";
    const interviewLink = document.getElementById("interviewLink")?.value?.trim() || "";
    const date = document.getElementById("interviewDate")?.value || "";
    const mobileNumber = document.getElementById("mobileNumber")?.value?.trim() || "";
    const aboutProject = document.getElementById("projectDescription")?.value?.trim()
      || document.getElementById("aboutProject")?.value?.trim() || "";

    if (!projectName) { alert("Please fill in the Project Name."); return; }
    if (!date) { alert("Please select the Date of Interview."); return; }

    // ── Collect candidates ──
    const candidates = [];
    document.querySelectorAll(".candidate-box").forEach(c => {
      // Filter out display-only inputs so index mapping remains intact
      const inputs = Array.from(c.querySelectorAll("input")).filter(inp => !inp.classList.contains('edu-qual-display') && !inp.classList.contains('rel-exp-display') && !inp.classList.contains('job-resp-display'));
      const designationSelect = c.querySelector(".designation-select");

      candidates.push({
        name: inputs[0]?.value || "",
        designation: designationSelect?.value || "",
        email: inputs[1]?.value || "",
        mobile: inputs[2]?.value || "",
        currentLocation: inputs[3]?.value || "",
        qualification: inputs[4]?.value || "",
        totalExperience: inputs[5]?.value || "",
        currCompany: inputs[6]?.value || "",
        currDesignation: inputs[7]?.value || "",
        annualSalary: inputs[8]?.value || "",
        expectedCtc: inputs[9]?.value || "",
        noticePeriod: inputs[10]?.value || "",
        age: inputs[11]?.value || "",
        availability: inputs[12]?.value || "",
        interviewMode: inputs[13]?.value || "",
        reportingTime: inputs[14]?.value || "",
        status: "Pending"
      });
    });


    const interviewData = {
      projectName, projectCode, department, venue, interviewLink,
      date, mobileNumber, aboutProject, candidates,
      reportingTime: candidates[0]?.reportingTime || "09:00"
    };

    // ── Save to backend ──
    let savedToBackend = false;
    try {
      const response = await fetch(`${API_BASE}/interviews`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(interviewData)
      });
      const result = await response.json();
      if (response.ok && result.success !== false) {
        savedToBackend = true;
        console.log("[Interview] Saved to backend:", result);
      } else {
        console.warn("[Interview] Backend responded with error:", result);
      }
    } catch (err) {
      console.error("[Interview] Network error, saving locally:", err);
    }

    // ── Always save to localStorage as backup ──
    let interviewList = JSON.parse(localStorage.getItem("interviews")) || [];
    candidates.forEach(candidate => {
      interviewList.push({
        project: projectName,
        projectCode: projectCode,
        department: department,
        venue: venue,
        interviewLink: interviewLink,
        date: date,
        reportingTime: candidate.reportingTime,
        mobileNumber: mobileNumber,
        aboutProject: aboutProject,
        name: candidate.name,
        email: candidate.email,
        status: "Pending"
      });
    });
    localStorage.setItem("interviews", JSON.stringify(interviewList));

    // ── Feedback & redirect ──
    closeInterviewForm();
    const msg = savedToBackend
      ? `✅ Interview form submitted! ${candidates.length} candidate(s) saved.`
      : `✅ Saved locally. Backend may be unavailable.`;

    if (confirm(msg + "\n\nGo to Interview Invites list now?")) {
      window.location.href = "interviews.html";
    }
  });
}

let candidateCount = 0;
let fetchedDesignations = [];

function updateCandidateDesignationDropdowns() {
  const designations = window._interviewDesignations || [];
  document.querySelectorAll(".designation-select").forEach(select => {
    const currentVal = select.getAttribute("data-value") || select.value;
    select.innerHTML = '<option value="">Select Designation</option>';

    if (designations.length === 0) {
      // If we have a current value but no designations fetched, keep the current value as an option
      if (currentVal) {
        const opt = document.createElement("option");
        opt.value = currentVal;
        opt.textContent = currentVal;
        opt.selected = true;
        select.appendChild(opt);
      } else {
        select.innerHTML = '<option value="">No designations found</option>';
      }
      return;
    }

    designations.forEach(d => {
      const opt = document.createElement("option");
      opt.value = d;
      opt.textContent = d;
      if (d === currentVal) opt.selected = true;
      select.appendChild(opt);
    });

    if (currentVal && designations.includes(currentVal)) {
      select.value = currentVal;
      select.dispatchEvent(new Event('change'));
    }
  });
}



function addCandidate(data = {}) {
  candidateCount++;
  const container = document.getElementById("candidateContainer");
  const div = document.createElement("div");
  div.classList.add("candidate-box");

  const {
    name = "",
    designation = "",
    mobile = "",
    email = "",
    time = "",
    currentLocation = "",
    qualification = "",
    totalExperience = "",
    currCompany = "",
    currDesignation = "",
    annualSalary = "",
    expectedCtc = "",
    noticePeriod = "",
    age = "",
    availability = "",
    interviewMode = ""
  } = data;

  div.innerHTML = `
    <h4>
      Candidate ${candidateCount}
      <button type="button" onclick="removeCandidate(this)" class="remove-btn" style="padding: 4px 12px; font-size: 11px;">-</button>
    </h4>

      <div class="form-group">
        <label>Designation</label>
        <select class="designation-select" required>
          <option value="">Select Designation</option>
          ${designation ? `<option value="${designation}" selected>${designation}</option>` : ''}
        </select>
        <div style="margin-top: 5px; display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
          <div style="flex: 1;">
            <label style="font-size: 11px; color: #666;">Educationcal Qualification Required</label>
            <input type="text" class="edu-qual-display" readonly onclick="viewFieldDetail('Educational Qualification', this.value)" style="background:#f8f9fa; font-size: 12px; padding: 5px; width: 100%; border: 1px solid #ddd; border-radius: 4px; cursor: pointer;">
          </div>
          <div style="flex: 1;">
            <label style="font-size: 11px; color: #666;">Relevant Experience Required</label>
            <input type="text" class="rel-exp-display" readonly onclick="viewFieldDetail('Relevant Experience', this.value)" style="background:#f8f9fa; font-size: 12px; padding: 5px; width: 100%; border: 1px solid #ddd; border-radius: 4px; cursor: pointer;">
          </div>
        </div>
        <div style="margin-top: 5px;">
          <label style="font-size: 11px; color: #666; font-weight: 600;">Job Responsibilities</label>
          <input type="text" class="job-resp-display" readonly onclick="viewFieldDetail('Job Responsibilities', this.value)" style="background:#f0f7ff; font-size: 12px; padding: 5px; width: 100%; border: 1px solid #ddd; border-radius: 4px; cursor: pointer; text-overflow: ellipsis; white-space: nowrap; overflow: hidden;">
        </div>


    <div class="candidate-grid">
      <div class="form-group">
        <label>Name</label>
        <input type="text" placeholder="Full Name" required value="${name}">
      </div>

      <div class="form-group">
        <label>Email ID</label>
        <input type="email" placeholder="email@example.com" required value="${email}">
      </div>

      <div class="form-group">
        <label>Phone Number</label>
        <input type="text" placeholder="Mobile Number" required value="${mobile}">
      </div>

      <div class="form-group">
        <label>Current Location</label>
        <input type="text" placeholder="City, State" value="${currentLocation}">
      </div>

      <div class="form-group">
        <label>Educational Qualifications</label>
        <input type="text" placeholder="e.g. MBA, B.Tech" value="${qualification}">
      </div>

      <div class="form-group">
        <label>Total Experience</label>
        <input type="text" placeholder="Years/Months" value="${totalExperience}">
      </div>

      <div class="form-group">
        <label>Current Company Name</label>
        <input type="text" placeholder="Company Name" value="${currCompany}">
      </div>

      <div class="form-group">
        <label>Current Designation</label>
        <input type="text" placeholder="Current Role" value="${currDesignation}">
      </div>

      <div class="form-group">
        <label>Annual Salary</label>
        <input type="text" placeholder="Current CTC" value="${annualSalary}">
      </div>

      <div class="form-group">
        <label>Expected CTC</label>
        <input type="text" placeholder="Expected Salary" value="${expectedCtc}">
      </div>

      <div class="form-group">
        <label>Notice Period / Availability to Join</label>
        <input type="text" placeholder="e.g. 30 Days / Immediate" value="${noticePeriod}">
      </div>

      <div class="form-group">
        <label>Age</label>
        <input type="text" placeholder="Years" value="${age}">
      </div>

      <div class="form-group">
        <label>Availability</label>
        <input type="text" placeholder="e.g. Tomorrow 10 AM" value="${availability}">
      </div>

      <div class="form-group">
        <label>Mode of Interview</label>
        <input type="text" placeholder="e.g. Virtual (Teams/Zoom)" value="${interviewMode}">
      </div>

      <div class="form-group">
        <label>Reporting Time</label>
        <input type="time" required value="${time}">
      </div>
    </div>
    </div>
  `;

  container.appendChild(div);

  // Applicant Name search dropdown for shortlisted candidates
  const nameInput = div.querySelector('.candidate-grid input[type="text"]');
  const nameSuggestionBox = document.createElement("div");
  nameSuggestionBox.className = "applicant-name-suggestions";
  nameSuggestionBox.style.cssText = `
    position: absolute; z-index: 9999; background: #fff;
    border: 1px solid #ddd; border-radius: 8px;
    box-shadow: 0 4px 12px rgba(0,0,0,0.1);
    max-height: 220px; overflow-y: auto; display: none;
    min-width: 280px;
  `;
  nameInput.parentElement.style.position = "relative";
  nameInput.parentElement.appendChild(nameSuggestionBox);

  let nameSearchTimeout;
  nameInput.addEventListener("input", function () {
    clearTimeout(nameSearchTimeout);
    const query = this.value.trim();
    if (query.length < 2) { nameSuggestionBox.style.display = "none"; return; }
    nameSearchTimeout = setTimeout(() => {
      fetchShortlistedByName(query, nameSuggestionBox, div);
    }, 300);
  });

  document.addEventListener("click", function (e) {
    if (!nameInput.contains(e.target) && !nameSuggestionBox.contains(e.target)) {
      nameSuggestionBox.style.display = "none";
    }
  });

  const select = div.querySelector('.designation-select');
  if (select) {
    select.addEventListener('change', function () {
      const req = (window._designationRequirements || {})[this.value] || {};
      const eduEl = div.querySelector('.edu-qual-display');
      const expEl = div.querySelector('.rel-exp-display');
      const jobEl = div.querySelector('.job-resp-display');
      if (eduEl) eduEl.value = req.educationQual || "";
      if (expEl) expEl.value = req.relevantExp || "";
      if (jobEl) jobEl.value = req.jobResp || "";
    });

    // Populate designation dropdown if designations already loaded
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
      // Trigger update
      select.dispatchEvent(new Event('change'));
    }
  }


  // Populate dropdown for this new candidate
  updateCandidateDesignationDropdowns();
}

function calculateAgeFromDob(dob) {
  if (!dob) return "";
  const birthDate = new Date(dob);
  if (isNaN(birthDate)) return "";
  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();
  const m = today.getMonth() - birthDate.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) age--;
  return age;
}

async function fetchShortlistedByName(query, suggestionBox, candidateDiv) {
  let rawProjectName = document.getElementById("projectName")?.value?.trim() || "";
  let projectName = rawProjectName;
  
  // If the input has the format "Project Name (CODE)", extract just the project name
  const match = rawProjectName.match(/^(.*?)\s*\([^)]+\)$/);
  if (match) {
    projectName = match[1].trim();
  }
  
  // Fallback to window object
  if (!projectName && window._selectedInterviewProject) {
    projectName = window._selectedInterviewProject.projectName || window._selectedInterviewProject["Project Name"] || "";
  }
  
  console.log("[Debug] Fetching shortlisted for project:", projectName, "| query:", query, "| rawInput:", rawProjectName);
  
  try {
    const token = localStorage.getItem("token");
    // Pass both name query AND project filter
    let url = `${API_BASE}/jobs/applications?status=shortlisted`;
    if (projectName) url += `&projectName=${encodeURIComponent(projectName)}`;
    
    const res = await fetch(url, {
      headers: { "Authorization": "Bearer " + token }
    });
    const data = await res.json();
    const allApplicants = data.applications || data || [];
    const applicants = allApplicants.filter(a => {
      const isShortlisted = a.status === 'shortlisted';
      const nameMatch = a.fullName?.toLowerCase().includes(query.toLowerCase());
      const projectMatch = !projectName || 
        a.projectName?.toLowerCase().trim() === projectName.toLowerCase().trim();
      return isShortlisted && nameMatch && projectMatch;
    });
    
    suggestionBox.innerHTML = "";
    if (!applicants.length) { suggestionBox.style.display = "none"; return; }
    
    applicants.forEach(applicant => {
      const item = document.createElement("div");
      item.style.cssText = "padding: 10px 14px; cursor: pointer; border-bottom: 1px solid #f5f5f5; font-size: 13px;";
      item.innerHTML = `
        <div style="font-weight:600; color:#1a1a2e;">${applicant.fullName}</div>
        <div style="font-size:11px; color:#888;">${applicant.designation} · ${applicant.projectName}</div>
      `;
      item.addEventListener("mouseenter", () => item.style.background = "#f0f7ff");
      item.addEventListener("mouseleave", () => item.style.background = "#fff");
      item.addEventListener("click", () => {
        // Autofill all fields in THIS candidate box
        const inputs = Array.from(candidateDiv.querySelectorAll("input"))
          .filter(inp => !inp.classList.contains('edu-qual-display') && !inp.classList.contains('rel-exp-display') && !inp.classList.contains('job-resp-display'));
        
        inputs[0].value = applicant.fullName        || "";  // Name
        inputs[1].value = applicant.email           || "";  // Email
        inputs[2].value = applicant.phone           || "";  // Phone
        inputs[3].value = applicant.preferredLocation || ""; // Current Location
        inputs[4].value = applicant.qualification   || "";  // Educational Qualification
        inputs[5].value = applicant.experience      || "";  // Total Experience
        inputs[6].value = applicant.currentEmployer || "";  // Current Company
        inputs[7].value = applicant.currentDesignation || ""; // Current Designation
        inputs[8].value = applicant.currentCtc      || "";  // Annual Salary
        
        if (inputs[11] !== undefined) {
          inputs[11].value = calculateAgeFromDob(applicant.dob);
        }
        
        // Set designation dropdown
        const desigSelect = candidateDiv.querySelector(".designation-select");
        if (desigSelect && applicant.designation) {
          // Try to match existing option first
          const opt = Array.from(desigSelect.options).find(o => o.value === applicant.designation);
          if (opt) {
            desigSelect.value = applicant.designation;
          } else {
            // Add as new option and select
            const newOpt = document.createElement("option");
            newOpt.value = applicant.designation;
            newOpt.textContent = applicant.designation;
            newOpt.selected = true;
            desigSelect.appendChild(newOpt);
          }
          desigSelect.dispatchEvent(new Event("change"));
        }
        
        suggestionBox.style.display = "none";
      });
      suggestionBox.appendChild(item);
    });
    
    suggestionBox.style.display = "block";
  } catch (err) {
    console.error("[Interview] Applicant name search failed:", err);
    suggestionBox.style.display = "none";
  }
}

// ── Column mapping: maps internal field names → accepted Excel column header aliases ──
const EXCEL_COLUMN_MAP = {
  name: ["Name", "Full Name", "Candidate Name"],
  designation: ["Position", "Job Position", "Designation", "Job Title", "Role"],
  email: ["Email ID", "Email", "E-mail", "Email Address"],
  mobile: ["Phone Number", "Phone", "Mobile", "Mobile Number", "Contact"],
  currentLocation: ["Current Location", "Location", "City"],
  qualification: ["Educational Qualifications", "Education", "Qualification", "Qualifications"],
  totalExperience: ["Total Experience", "Experience", "Total Exp", "Exp (Years)"],
  currCompany: ["Curr. Company name", "Current Company", "Company", "Employer"],
  currDesignation: ["Curr. Company Designation", "Current Designation", "Current Role"],
  annualSalary: ["Annual Salary", "Current CTC", "CTC", "Current Salary"],
  expectedCtc: ["Expected CTC", "Expected Salary", "Expected Package"],
  noticePeriod: ["Notice period/ Availability to join", "Notice Period", "Notice", "Availability to Join"],
  age: ["Age", "Candidate Age"],
  availability: ["Availability", "Available From", "Interview Availability"],
  interviewMode: ["Mode of Interview", "Interview Mode", "Mode"],
};

// ── Helper: resolve a flexible column from a row using alias list ──
function resolveColumn(row, aliases) {
  for (const alias of aliases) {
    if (row[alias] !== undefined && row[alias] !== null && row[alias] !== "") {
      return String(row[alias]).trim();
    }
  }
  return "";
}

// ── Helper: show a non-blocking toast notification ──
function showUploadToast(message, isError = false) {
  const existing = document.getElementById("bulkUploadToast");
  if (existing) existing.remove();

  const toast = document.createElement("div");
  toast.id = "bulkUploadToast";
  toast.style.cssText = `
    position: fixed; bottom: 30px; right: 30px; z-index: 99999;
    background: ${isError ? "#dc3545" : "#2563eb"};
    color: white; padding: 14px 22px; border-radius: 50px;
    font-size: 14px; font-weight: 600; box-shadow: 0 8px 24px rgba(0,0,0,0.18);
    display: flex; align-items: center; gap: 10px;
    animation: slideUpFade 0.4s ease;
    max-width: 380px;
  `;

  const icon = isError ? "⚠️" : "✅";
  toast.innerHTML = `<span>${icon}</span><span>${message}</span>`;

  // Inject animation if not already present
  if (!document.getElementById("toastKeyframes")) {
    const style = document.createElement("style");
    style.id = "toastKeyframes";
    style.textContent = `
      @keyframes slideUpFade {
        from { transform: translateY(20px); opacity: 0; }
        to   { transform: translateY(0);   opacity: 1; }
      }
    `;
    document.head.appendChild(style);
  }

  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 4000);
}

// ── Main upload handler ──
function handleBulkInterviewUpload(event) {
  const file = event.target.files[0];
  event.target.value = ""; // reset input immediately for re-upload support

  if (!file) return;

  // Validate file type
  const validTypes = [
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.ms-excel"
  ];
  const validExtensions = /\.(xlsx|xls)$/i;
  if (!validTypes.includes(file.type) && !validExtensions.test(file.name)) {
    showUploadToast("Invalid file type. Please upload an .xlsx or .xls file.", true);
    return;
  }

  const reader = new FileReader();

  reader.onload = function (e) {
    try {
      const data = new Uint8Array(e.target.result);
      const workbook = XLSX.read(data, { type: "array" });

      if (!workbook.SheetNames.length) {
        showUploadToast("The workbook has no sheets.", true);
        return;
      }

      const worksheet = workbook.Sheets[workbook.SheetNames[0]];
      const jsonData = XLSX.utils.sheet_to_json(worksheet, { defval: "" });

      if (!jsonData.length) {
        showUploadToast("The Excel file is empty or has no data rows.", true);
        return;
      }

      // Clear container if it only has a single empty candidate box
      const container = document.getElementById("candidateContainer");
      if (container && container.children.length === 1) {
        const inputs = container.children[0].querySelectorAll("input");
        const isEmpty = Array.from(inputs).every(inp => !inp.value.trim());
        if (isEmpty) {
          container.innerHTML = "";
          candidateCount = 0;
        }
      }

      // Loop through each row and create a candidate
      let added = 0;
      jsonData.forEach((row, idx) => {
        // Skip fully-empty rows
        const hasContent = Object.values(row).some(v => String(v).trim() !== "");
        if (!hasContent) return;

        const candidateData = {};
        for (const [field, aliases] of Object.entries(EXCEL_COLUMN_MAP)) {
          candidateData[field] = resolveColumn(row, aliases);
        }
        candidateData.time = ""; // reporting time not in Excel

        addCandidate(candidateData);
        added++;
      });

      showUploadToast(`${added} candidate${added !== 1 ? "s" : ""} imported successfully!`);

    } catch (err) {
      console.error("[BulkUpload] Parse error:", err);
      showUploadToast("Failed to parse the Excel file. Please check the format.", true);
    }
  };

  reader.onerror = function () {
    showUploadToast("Could not read the file. Please try again.", true);
  };

  reader.readAsArrayBuffer(file);
}



function removeCandidate(button) {
  const candidateBox = button.closest(".candidate-box");
  candidateBox.remove();
}

window.addEventListener("load", function () {

  const table = document.querySelector("#interviewTable tbody");

  if (table) {
    const interviews = JSON.parse(localStorage.getItem("interviews")) || [];

    interviews.forEach(i => {
      table.innerHTML += `
        <tr>
          <td>${i.project}</td>
          <td>${i.department}</td>
          <td>${i.date}</td>
          <td>${i.reportingTime || ""}</td>
          <td>${i.name}</td>
          <td>${i.email}</td>
        </tr>
      `;
    });
  }

});

function goToInterviews() {
  window.location.href = "interviews.html";
}


function goToProjectCodes() {
  window.location.href = "ProjectCodes.html";
}


async function generateProjectCodeFromForm() {
  const get = (id) => document.getElementById(id);

  // Grab all values
  const shortFormValue = (get("pcProjectShortForm")?.value || get("pcClient")?.value || "").toUpperCase().replace(/[^A-Z0-9]/g, "").substring(0, 4);
  const baseLocationValue = (get("pcBaseLocation")?.value || "").toUpperCase();
  const countryInput = (get("pcCountry")?.value || "").toUpperCase();
  const billingState = get("pcBillingState")?.value || "";
  const yearValue = get("startYear")?.value || "";
  const buValue = (get("pcBUCode")?.value || "").toUpperCase();

  const locationMap = {
    "DELHI": "DL", "HYDERABAD": "HY", "TELANGANA": "TG", "HARYANA": "HR",
    "PUNJAB": "PB", "RAJASTHAN": "RJ", "KARNATAKA": "KA", "TAMIL NADU": "TN",
    "MAHARASHTRA": "MH", "WEST BENGAL": "WB", "UTTAR PRADESH": "UP"
  };

  const shortAbbr = shortFormValue ? shortFormValue : "";
  const baseAbbr = baseLocationValue ? (locationMap[baseLocationValue] || baseLocationValue.substring(0, 2)) : "";
  const countryAbbr = countryInput ? ((countryInput === "INDIA" || countryInput === "BHARAT") ? "IN" : countryInput.substring(0, 2)) : "";
  const billingAbbr = billingState || "";
  const year2 = yearValue ? yearValue.substring(2, 4) : "";
  const buAbbr = buValue ? buValue.substring(0, 4) : "";

  // ── Get all existing project codes to determine next sequential number ──
  let projectCodes = [];
  try {
    const res = await fetch(`${API_BASE}/project-codes`, { headers: getAuthHeaders() });
    const data = await res.json();
    if (data.success && Array.isArray(data.requests)) {
      projectCodes = data.requests.map(r => (r.generatedCode || r["Project Code"] || ""));
    }
  } catch (_) { }

  // Merge with localStorage
  const localCodes = (JSON.parse(localStorage.getItem("projectCodes") || "[]")).map(p => p.generatedCode || p["Project Code"] || "");
  const allCodes = Array.from(new Set([...projectCodes, ...localCodes]));

  // ── Find highest existing 4-digit suffix ──
  let maxNum = 100; // so first code starts after 0100 -> 0101
  allCodes.forEach(code => {
    if (typeof code === "string" && code.length >= 4) {
      const lastFour = parseInt(code.slice(-4), 10);
      if (!isNaN(lastFour) && lastFour > maxNum) maxNum = lastFour;
    }
  });

  const nextNum = maxNum + 1;
  const runningNumber = String(nextNum).padStart(4, "0");
  const code = `${baseAbbr}${countryAbbr}${billingAbbr}${year2}${buAbbr}${runningNumber}`;

  const outEl = get("pcGeneratedCode");
  if (outEl) outEl.value = code;
}

// Add event listeners for real-time project code generation
document.addEventListener("DOMContentLoaded", () => {
  const ids = ["pcMinistryState", "pcClient", "pcProjectShortForm", "pcProjectName", "pcBaseLocation", "pcCountry", "pcBillingState", "startYear", "pcBUCode"];
  ids.forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener("input", generateProjectCodeFromForm);
      el.addEventListener("change", generateProjectCodeFromForm);
    }
  });
});

async function saveProjectCode() {
  const genCode = (document.getElementById("pcGeneratedCode")?.value || "").trim();
  if (!genCode) {
    alert("⚠️ Please fill all fields first to generate the project code.");
    return;
  }

  // ── Check if the last 4 digits (suffix) already exist ──
  const newSuffix = genCode.slice(-4);
  let existingCodes = [];
  try {
    const res = await fetch(`${API_BASE}/project-codes`, { headers: getAuthHeaders() });
    const data = await res.json();
    if (data.success && Array.isArray(data.requests)) {
      existingCodes = data.requests.map(r => r.generatedCode || r["Project Code"] || "");
    }
  } catch (_) { }

  const localCodes = JSON.parse(localStorage.getItem("projectCodes") || "[]").map(p => p.generatedCode || p["Project Code"] || "");
  const allCodes = Array.from(new Set([...existingCodes, ...localCodes]));

  const suffixExists = allCodes.some(code => {
    if (typeof code === "string" && code.length >= 4) {
      return code.slice(-4) === newSuffix;
    }
    return false;
  });

  if (suffixExists) {
    alert("Generated code already exists");
    return;
  }

  const formData = new FormData();
  formData.append("ministryState", document.getElementById("pcMinistryState")?.value || "");
  formData.append("client", document.getElementById("pcClient")?.value || "");
  formData.append("projectShortForm", document.getElementById("pcProjectShortForm")?.value || "");
  formData.append("projectName", document.getElementById("pcProjectName")?.value || "");
  formData.append("baseLocation", document.getElementById("pcBaseLocation")?.value || "");
  formData.append("country", document.getElementById("pcCountry")?.value || "");
  formData.append("billingState", document.getElementById("pcBillingState")?.value || "");
  formData.append("startYear", document.getElementById("startYear")?.value || "");
  formData.append("buCode", document.getElementById("pcBUCode")?.value || "");
  formData.append("accountManager", document.getElementById("pcAccountManager")?.value || "");
  formData.append("reportingManager", document.getElementById("pcReportingManager")?.value || "");
  formData.append("generatedCode", genCode);
  formData.append("status", "approved");
  formData.append("createdDate", new Date().toLocaleDateString());

  const fileInput = document.getElementById("pcWorkOrder");
  if (fileInput && fileInput.files[0]) {
    formData.append("workOrder", fileInput.files[0]);
  }

  // ── Local backup ──
  (function saveToLocal() {
    let projectCodes = JSON.parse(localStorage.getItem("projectCodes") || "[]");
    const localData = {};
    formData.forEach((value, key) => {
      if (typeof value === "string") localData[key] = value;
    });
    const alreadyThere = projectCodes.some(p => p.generatedCode === localData.generatedCode);
    if (!alreadyThere) {
      projectCodes.push(localData);
      localStorage.setItem("projectCodes", JSON.stringify(projectCodes));
    }
  })();

  // ── Save to backend ──
  let savedOk = false;
  try {
    const res = await fetch(`${API_BASE}/project-codes`, {
      method: "POST",
      body: formData // multipart/form-data will be automatic
    });

    const result = await res.json().catch(() => ({}));

    if (res.ok && result.success !== false) {
      savedOk = true;
      alert("✅ Project Code Saved Successfully!");
    } else {
      const errMsg = result.message || `HTTP ${res.status}`;
      console.error("[saveProjectCode] Backend error:", errMsg);
      alert(`⚠️ Saved locally. Backend responded: ${errMsg}\nData is saved in this browser — please ensure the server is running to sync to database.`);
    }
  } catch (err) {
    console.error("[saveProjectCode] Network error:", err);
    alert("⚠️ Backend not reachable. Data saved locally in this browser.");
  }

  // ── Reset form fields so the next entry starts fresh ──
  const fieldIds = [
    "pcMinistryState", "pcClient", "pcProjectShortForm", "pcProjectName", "pcBaseLocation",
    "pcCountry", "pcBillingState", "startYear", "pcBUCode",
    "pcAccountManager", "pcReportingManager", "pcGeneratedCode"
  ];
  fieldIds.forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = "";
  });
  if (fileInput) fileInput.value = "";

  // ── Refresh table if on ProjectCodes page, re-generate next code ──
  if (typeof renderProjectCodeTable === "function") {
    await renderProjectCodeTable();
  }
  // Re-generate so next code shows +1
  await generateProjectCodeFromForm();

  // Navigate to ProjectCodes page
  window.location.href = "ProjectCodes.html";
}

// ── Helper to escape HTML ──
function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// Resolve work order path from project object by checking known keys and scanning recursively for file view URLs
function resolveWorkOrderPath(obj) {
  if (!obj) return '';

  const isFileString = (s) => typeof s === 'string' && (s.includes('/api/files/view') || s.includes('/files/view'));

  const candidates = ['workOrderPath','workOrderUrl','workOrder','workOrderPathFull','work_order_path','work_order'];
  try {
    for (const k of candidates) {
      const v = obj[k];
      if (!v) continue;
      if (typeof v === 'string' && isFileString(v)) return v;
      if (typeof v === 'string' && (v.startsWith('http') || v.startsWith('/') || v.startsWith('uploads/'))) return v;
    }

    const seen = new Set();
    function scan(v) {
      if (!v || seen.has(v)) return '';
      seen.add(v);
      if (typeof v === 'string') {
        if (isFileString(v)) return v;
        if (v.startsWith('http') && v.includes('/files/view')) return v;
        return '';
      }
      if (Array.isArray(v)) {
        for (const it of v) {
          const r = scan(it);
          if (r) return r;
        }
        return '';
      }
      if (typeof v === 'object') {
        for (const key in v) {
          const r = scan(v[key]);
          if (r) return r;
        }
      }
      return '';
    }

    return scan(obj) || '';
  } catch (e) {
    return '';
  }
}

// ── generateProjectRowHtml: returns <tr> content based on role and options ──
function generateProjectRowHtml(p, options = {}) {
  const activeRole = localStorage.getItem("employeeType") || "";
  const loggedInEmail = (localStorage.getItem("email") || "").toLowerCase();
  const isOwner = (p.submittedByEmail || "").toLowerCase() === loggedInEmail;
  const fullAccessRoles = ["HR Admin", "Accounts"];
  const isFullAccess = fullAccessRoles.includes(activeRole);
  const isVerticalAdmin = activeRole === "Vertical Admin";
  const isVerticalHead = activeRole === "Vertical Head" || activeRole === "BHR";
  const currentTab = window._currentProjectTab || options.currentTab || 'all';

  const name = p.projectName || p["Project Name"] || "";
  const code = p.generatedCode || p["Project Code"] || "";
  const client = p.client || p["Client Name"] || p["Client"] || "";
  const ministry = p.ministryState || p["Ministry/State"] || p["Ministry / State"] || "";
  const revenueBooked = p.revenueBooked || "";
  const period = p.period || "";
  const am = p.accountManager || p["Account Manager"] || "—";
  const rm = p.reportingManager || p["Reporting Manager"] || "—";
  const docId = p._id || "";



  const isVerticalUser = ["Vertical Admin", "Vertical Head", "BHR"].includes(activeRole);
  const selectionCompleted = localStorage.getItem("projectSelectionCompleted") === "true";

  // Full access for HR Admin and Accounts.
  // Vertical Admin gets full access ONLY in "My Projects" tab to match Accounts table structure.
  // Vertical Head NEVER gets financials (IT Admin-like view only).
  let showFinancials = isFullAccess || (isVerticalAdmin && currentTab === 'my');
  let showAccountManager = true; // Always visible for these roles now per user request
  // Action column: hidden for Vertical users on "All Projects" tab (IT Admin-like)
  let showAction = isFullAccess || !(isVerticalUser && currentTab === 'all');

  let revenueTd = "", periodTd = "";
  let displayRevenue = "";
  if (showFinancials) {
    const revenueBookedArr = Array.isArray(p.revenueBooked) ? p.revenueBooked : [];
    const revenueDataStr = esc(JSON.stringify(revenueBookedArr));
    const defaultFy = (window._currentFyFilter && window._currentFyFilter !== "all") ? window._currentFyFilter : period;

    if (activeRole === "Accounts" && docId && options.inEditMode) {
      const fyOptions = options.fyOptions || [];
      const entry = revenueBookedArr.find(r => r.fy === defaultFy);
      displayRevenue = entry ? entry.amount : "";

      const periodDropdown = `<select id="period_${docId}" ${options.inEditMode ? "" : "disabled"} style="padding:4px 6px;border:1px solid #ccc;border-radius:4px;font-size:12px;width:116px;background:${options.inEditMode ? "#fff" : "#f8fafc"};"
        onchange="const data = ${revenueDataStr.replace(/"/g, '&quot;')}; const fy = this.value; const entry = data.find(r => r.fy === fy); document.getElementById('rev_${docId}').value = entry ? entry.amount : '';">
        <option value="">— Select FY —</option>
        ${fyOptions.map(fy => `<option value="${fy}"${fy === defaultFy ? " selected" : ""}>${fy}</option>`).join("")}
      </select>`;
      revenueTd = `<td><input id="rev_${docId}" type="text" ${options.inEditMode ? "" : "disabled"} value="${esc(displayRevenue)}" 
        oninput="this.value = this.value.replace(/[^0-9,.]/g, '')"
        placeholder="e.g. 100000" style="width:110px;padding:4px 6px;border:1px solid #ccc;border-radius:4px;font-size:12px;background:${options.inEditMode ? "#fff" : "#f8fafc"};"></td>`;
      periodTd = `<td>${periodDropdown}</td>`;
    } else {
      let displayPeriod = "—";
      if (window._currentFyFilter && window._currentFyFilter !== "all") {
        const entry = revenueBookedArr.find(r => r.fy === window._currentFyFilter);
        displayRevenue = entry ? entry.amount : "";
        displayPeriod = window._currentFyFilter;
      } else {
        const sum = revenueBookedArr.reduce((s, r) => s + (Number(r.amount) || 0), 0);
        displayRevenue = sum > 0 ? sum : "";
        displayPeriod = "Multiple";
      }
      revenueTd = `<td>${esc(displayRevenue || "—")}</td>`;
      periodTd = `<td>${esc(displayPeriod || "—")}</td>`;
    }
  }

  let rowContent = "";
  
  // Selection checkbox for Vertical Admin initial setup (NOT Vertical Head)
  if (isVerticalAdmin && currentTab === "my" && !selectionCompleted) {
    rowContent += `<td><input type="checkbox" class="project-claim-chk" value="${docId}"></td>`;
  } else if (activeRole === "Accounts") {
    rowContent += `<td><input type="checkbox" class="accounts-sum-chk" data-revenue="${esc(displayRevenue || '0')}" value="${docId}"></td>`;
  }


  rowContent += `
    <td>
      <div>${esc(name)}</div>
      <strong style="color:#006db7; display:block; margin-top:4px;">${esc(code)}</strong>
    </td>
    <td>${esc(client)}</td>
    <td>${esc(ministry)}</td>
  `;
  
  if (showFinancials) {
    rowContent += revenueTd + periodTd;
  }
  
  if (showAccountManager) {
    rowContent += `<td>${esc(am)}</td>`;
  }
  
  rowContent += `<td>${esc(rm)}</td>`;

  // Action column logic — hidden for Vertical users on "All Projects" tab
  if (showAction) {
    if (options.renderActions) {
      rowContent += `<td>${options.renderActions(p)}</td>`;
    } else {
      rowContent += `
        <td>
          <button class="act-btn act-view" onclick="viewRequest('${docId}', '${code}')">👁 View</button>
        </td>
      `;
    }
  }
  
  return rowContent;
}

// ── syncProjectTableHeaders: adjusts <thead> columns based on role and tab ──
function syncProjectTableHeaders(tableId) {
  const tableHeader = document.querySelector(`#${tableId} thead tr`);
  if (!tableHeader) return;

  const activeRole = localStorage.getItem("employeeType") || "";
  const fullAccessRoles = ["HR Admin", "Accounts"];
  const isFullAccess = fullAccessRoles.includes(activeRole);
  const isVerticalAdmin = activeRole === "Vertical Admin";
  const isVerticalHead = activeRole === "Vertical Head" || activeRole === "BHR";
  const isVerticalUser = isVerticalAdmin || isVerticalHead;
  const selectionCompleted = localStorage.getItem("projectSelectionCompleted") === "true";
  const currentTab = window._currentProjectTab || 'all';

  const allCols = [
    { id: "col-name-code", text: "Project Name(Project Code)" },
    { id: "col-client", text: "Client Name" },
    { id: "col-ministry", text: "Ministry/State" },
    { id: "col-revenue", text: "Revenue Booked" },
    { id: "col-period", text: "Period" },
    { id: "col-am", text: "Account Manager" },
    { id: "col-rm", text: "Reporting Manager" },
    { id: "col-action", text: "Action" }
  ];

  let headerHtml = "";
  
  // Checkbox header for Vertical Admin initial setup only (NOT Vertical Head)
  if (isVerticalAdmin && currentTab === "my" && !selectionCompleted) {
    headerHtml += `<th>Select</th>`;
  } else if (activeRole === "Accounts") {
    headerHtml += `<th>Select <input type="checkbox" id="accountsSelectAllChk" onclick="if(window.toggleAllAccountsSum) toggleAllAccountsSum(this.checked);" style="margin-left: 5px; cursor: pointer;" title="Select All"></th>`;
  }



  allCols.forEach(col => {
    let visible = true;
    if (!isFullAccess) {
      // Financial columns: only visible for Vertical Admin on "My Projects" tab
      if (["col-revenue", "col-period"].includes(col.id)) {
        visible = (isVerticalAdmin && currentTab === "my");
      }
      // Action column: hidden for Vertical users on "All Projects" tab (IT Admin-like)
      if (col.id === "col-action") {
        visible = !(isVerticalUser && currentTab === "all");
      }
    }
    if (visible) headerHtml += `<th>${col.text}</th>`;
  });
  tableHeader.innerHTML = headerHtml;
}

// ── saveClaimedProjects: saves selected IDs for Vertical Admin ──
window.saveClaimedProjects = async function() {
  const chks = document.querySelectorAll(".project-claim-chk:checked");
  const projectIds = Array.from(chks).map(el => el.value);
  
  if (projectIds.length === 0) {
    alert("Please select at least one project to save.");
    return;
  }
  
  if (!confirm(`Are you sure you want to claim these ${projectIds.length} projects? This is a one-time process.`)) {
    return;
  }
  
  try {
    const res = await fetch(`${API_BASE}/project-codes/claim`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({ projectIds })
    });
    const data = await res.json();
    if (data.success) {
      alert("Projects saved successfully!");
      localStorage.setItem("projectSelectionCompleted", "true");
      location.reload(); // Reload to hide checkboxes and buttons
    } else {
      alert("Error: " + (data.message || "Failed to save projects"));
    }
  } catch (err) {
    console.error(err);
    alert("Connection error while saving projects.");
  }
};

// ── renderProjectCodeTable: fetches from backend first, falls back to localStorage ──
async function renderProjectCodeTable(filterTerm = "", fyFilter = "all") {
  const table = document.querySelector("#projectCodeTable tbody");
  if (!table) return;

  const activeRole = localStorage.getItem("employeeType") || "";
  const loggedInEmail = (localStorage.getItem("email") || "").toLowerCase();
  
  table.innerHTML = `<tr><td colspan="10" style="text-align:center;color:#888;">Loading...</td></tr>`;

  let projectCodes = [];

  // Try backend first
  try {
    const res = await fetch(`${API_BASE}/project-codes`, { headers: getAuthHeaders() })
    const data = await res.json();
    if (data.success && Array.isArray(data.requests)) {
      projectCodes = data.requests;
      localStorage.setItem("projectCodes", JSON.stringify(projectCodes));
    }
  } catch (_) {
    projectCodes = JSON.parse(localStorage.getItem("projectCodes") || "[]");
  }

  table.innerHTML = "";

  const term = (filterTerm || "").toLowerCase();
  const fySelected = (fyFilter || "all");
  window._currentFyFilter = fySelected;

  const filtered = projectCodes.filter(p => {
    const name = (p.projectName || p["Project Name"] || "").toLowerCase();
    const code = (p.generatedCode || p["Project Code"] || "").toLowerCase();
    const am = (p.accountManager || p["Account Manager"] || "").toLowerCase();
    const rm = (p.reportingManager || p["Reporting Manager"] || "").toLowerCase();
    const period = (p.period || "");
    const isOwner = (p.submittedByEmail || "").toLowerCase() === loggedInEmail;
    
    if (window._currentProjectTab === 'my' && !isOwner) return false;

    const hasRevenue = Array.isArray(p.revenueBooked) && p.revenueBooked.length > 0;
    const matchesFy = (
      fySelected === "all" || 
      !hasRevenue || 
      period === fySelected || 
      (Array.isArray(p.revenueBooked) && p.revenueBooked.some(r => r.fy === fySelected))
    );
    const matchesSearch = (!term || name.includes(term) || code.includes(term) || am.includes(term) || rm.includes(term) || period.toLowerCase().includes(term));

    return matchesFy && matchesSearch;
  }).sort((a, b) => {
    const numA = parseInt((a.generatedCode || a["Project Code"] || "").slice(-4), 10) || 0;
    const numB = parseInt((b.generatedCode || b["Project Code"] || "").slice(-4), 10) || 0;
    return numB - numA;
  });

  if (filtered.length === 0) {
    table.innerHTML = `<tr><td colspan="10" style="text-align:center;color:#888;">No approved project codes found.</td></tr>`;
    return;
  }

  const isAccounts = activeRole === "Accounts";
  const fyOptions = [
    "2023-24 FY",
    "2024-25 FY",
    "2025-26 FY",
    "2026-27 FY"
  ];

  if (typeof window._financialsEditMode === "undefined") window._financialsEditMode = false;
  const inEditMode = isAccounts && window._financialsEditMode;

  if (isAccounts && !document.getElementById("fin-action-bar")) {
    const bar = document.createElement("div");
    bar.id = "fin-action-bar";
    bar.style.cssText = "margin-bottom:14px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;justify-content:flex-end;";
    bar.innerHTML = `
      <button id="fin-update-btn" onclick="enableFinancialsEdit()" style="padding:8px 20px;background:#006db7;color:#fff;border:none;border-radius:7px;font-size:13px;font-weight:700;cursor:pointer;">✏ Update</button>
      <button id="fin-save-btn" onclick="saveAllFinancials()" disabled style="padding:8px 20px;background:#28a745;color:#fff;border:none;border-radius:7px;font-size:13px;font-weight:700;opacity:0.42;cursor:not-allowed;">💾 Save All</button>
      <span id="fin-status" style="font-size:12px;color:#555;margin-left:4px;"></span>
    `;
    const tableEl = document.getElementById("projectCodeTable");
    if (tableEl) tableEl.parentNode.insertBefore(bar, tableEl);
  }

  // Update button states based on mode
  const updateBtn = document.getElementById("fin-update-btn");
  const saveBtn = document.getElementById("fin-save-btn");
  if (updateBtn) {
    updateBtn.disabled = inEditMode;
    updateBtn.style.opacity = inEditMode ? "0.42" : "1";
    updateBtn.style.cursor = inEditMode ? "not-allowed" : "pointer";
  }
  if (saveBtn) {
    saveBtn.disabled = !inEditMode;
    saveBtn.style.opacity = inEditMode ? "1" : "0.42";
    saveBtn.style.cursor = inEditMode ? "pointer" : "not-allowed";
  }

  // Update headers
  syncProjectTableHeaders("projectCodeTable");

  filtered.forEach(p => {
    const row = document.createElement("tr");
    row.innerHTML = generateProjectRowHtml(p, { inEditMode, fyOptions });
    table.appendChild(row);
  });
}

// ── enableFinancialsEdit: unlock all inputs/selects when Update is clicked ──
window.enableFinancialsEdit = function () {
  window._financialsEditMode = true;
  
  // Re-render the table to switch from plain text to inputs
  const searchVal = document.getElementById("searchProjectCode")?.value || "";
  const fyFilter = document.getElementById("accFyFilter")?.value || "all";
  renderProjectCodeTable(searchVal, fyFilter);

  const status = document.getElementById("fin-status");
  if (status) { status.textContent = ""; status.style.color = "#555"; }
};

// ── saveAllFinancials: save every visible row then return to read-only mode ──
window.saveAllFinancials = async function () {
  const saveBtn = document.getElementById("fin-save-btn");
  const updateBtn = document.getElementById("fin-update-btn");
  const status = document.getElementById("fin-status");

  if (saveBtn) {
    saveBtn.textContent = "⏳ Saving...";
    saveBtn.disabled = true;
    saveBtn.style.opacity = "0.7";
  }

  const revInputs = document.querySelectorAll("[id^='rev_']");
  const selectedFY = document.getElementById("accFyFilter")?.value || "all";
  let ok = 0, fail = 0;

  try {
    for (const revInput of revInputs) {
      const docId = revInput.id.replace("rev_", "");
      const perSelect = document.getElementById(`period_${docId}`);
      const rawAmount = revInput.value.replace(/,/g, '').trim();
      const amount = parseFloat(rawAmount);
      
      let fy = perSelect ? perSelect.value : "";
      if (!fy || fy === "all") {
          fy = (selectedFY !== "all") ? selectedFY : "";
      }

      if (!fy || isNaN(amount)) {
        console.warn(`Skipping save for ${docId}: missing FY or invalid amount.`);
        continue;
      }

      try {
        const res = await fetch(`${API_BASE}/project-codes/${docId}/financials`, {
          method: "PATCH",
          headers: getAuthHeaders(),
          body: JSON.stringify({ fy: fy, amount: amount })
        });
        const d = await res.json();
        if (d.success) ok++; else fail++;
      } catch (err) {
        console.error("Error saving record:", docId, err);
        fail++;
      }
    }
  } catch (globalErr) {
    console.error("Global error in saveAllFinancials:", globalErr);
  } finally {
    // Return to read-only mode
    window._financialsEditMode = false;

    // Re-enable update button
    if (updateBtn) {
      updateBtn.disabled = false;
      updateBtn.style.opacity = "1";
      updateBtn.style.cursor = "pointer";
    }

    // Reset save button
    if (saveBtn) {
      saveBtn.textContent = "💾 Save All";
      saveBtn.disabled = true;
      saveBtn.style.opacity = "0.42";
      saveBtn.style.cursor = "not-allowed";
    }

    // Refresh table to show clean state and update local cache
    if (typeof renderProjectCodeTable === "function") {
      await renderProjectCodeTable(document.getElementById("searchProjectCode")?.value || "");
    }

    if (status) {
      status.style.color = fail ? "#c0392b" : "#27ae60";
      status.textContent = `✅ Saved ${ok} record${ok !== 1 ? "s" : ""}${fail ? ` | ❌ ${fail} failed` : ""}`;
      setTimeout(() => {
        if (status.textContent.startsWith("✅") || status.textContent.startsWith("❌")) {
          status.textContent = "";
          status.style.color = "#555";
        }
      }, 5000);
    }
  }
};


window.addEventListener("load", function () {

  const tableCheck = document.querySelector("#projectCodeTable");

  if (tableCheck) {
    renderProjectCodeTable();
    const searchInput = document.getElementById("searchProjectCode");
    if (searchInput) {
      searchInput.addEventListener("input", (e) => {
        const fyVal = document.getElementById("accFyFilter")?.value || "all";
        renderProjectCodeTable(e.target.value, fyVal);
      });
    }
  }

});


async function downloadProjectCodes() {
  const downloadBtn = document.querySelector("button[onclick='downloadProjectCodes()']");
  let originalHtml = "";
  if (downloadBtn) {
    originalHtml = downloadBtn.innerHTML;
    downloadBtn.innerHTML = `⏳ Downloading...`;
    downloadBtn.disabled = true;
    downloadBtn.style.opacity = "0.7";
    downloadBtn.style.cursor = "not-allowed";
  }

  try {
    const searchVal = document.getElementById("searchProjectCode")?.value || "";
    const fyVal = document.getElementById("accFyFilter")?.value || "all";
    const tabVal = window._currentProjectTab || "all";

    const res = await fetch(`${API_BASE}/project-codes/export?search=${encodeURIComponent(searchVal)}&fy=${encodeURIComponent(fyVal)}&tab=${encodeURIComponent(tabVal)}`, {
      headers: getAuthHeaders()
    });

    if (!res.ok) {
      throw new Error("Failed to generate download");
    }

    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `NISG_Project_Codes_${new Date().toISOString().slice(0, 10)}.xlsx`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  } catch (err) {
    console.error("Download Error:", err);
    alert("Error generating Excel file. Please try again.");
  } finally {
    if (downloadBtn) {
      downloadBtn.innerHTML = originalHtml;
      downloadBtn.disabled = false;
      downloadBtn.style.opacity = "";
      downloadBtn.style.cursor = "";
    }
  }
}

async function loadEmployees() {

  const searchValue = document.getElementById("projectFilter").value;
  const table = document.querySelector("#payrollTable tbody");

  table.innerHTML = "";

  try {
    const res = await fetch(`${API_BASE}/onboarding?project=${searchValue}`);
    const data = await res.json();

    const months = [
      "January",
      "February",
      "March",
      "April",
      "May",
      "June",
      "July",
      "August",
      "September",
      "October",
      "November",
      "December",
    ];
    const currentMonthName = new Date().toLocaleString("en-US", { month: "long" });

    const createMonthDropdown = (selectedMonth = "") => {
      return `
        <select name="month">
          ${months
          .map(
            (m) =>
              `<option value="${m}" ${m === selectedMonth ? "selected" : ""}>${m}</option>`
          )
          .join("")}
        </select>
      `;
    };

    data.forEach((emp) => {
      const employeeName = emp.employeeName || emp.name || "";
      const project = emp.projectName || emp.projectCode || "";
      const employeeCode = emp.employeeCode || "";
      const joiningDate = emp.dateOfJoining || "";

      const row = document.createElement("tr");
      row.innerHTML = `
        <td>${employeeName}</td>
        <td>${project}</td>
        <td>${employeeCode}</td>
        <td>${createMonthDropdown(currentMonthName)}</td>
        <td>
          <input type="date" name="joiningDate" value="${joiningDate}" disabled />
        </td>
        <td><input type="number" name="payDays" /></td>
        <td><input type="number" name="lwp" class="lwp" /></td>
        <td><input type="date" name="lastWorkingDay" class="lastWorkingDay" /></td>
      `;
      table.appendChild(row);
    });

    if (data.length === 0) {
      table.innerHTML = `<tr><td colspan="8">No employees found</td></tr>`;
    }

  } catch (err) {
    console.error(err);
    alert("Error fetching data");
  }
}


async function submitPayroll() {

  const rows = document.querySelectorAll("#payrollTable tbody tr");
  const selectedMonth = document.getElementById("monthFilter").value;

  if (selectedMonth === "all") {
    alert("Please select a specific month before saving payroll data.");
    return;
  }

  let payrollData = [];

  rows.forEach(row => {
    const name = row.children[0]?.innerText?.trim();
    const project = row.children[1]?.innerText?.trim();
    if (!name || !project) return;

    const payDaysEl = row.querySelector('input[name="payDays"]');
    const lwpEl = row.querySelector('input[name="lwp"]');
    const lastWorkingDayEl = row.querySelector('input[name="lastWorkingDay"]');

    payrollData.push({
      name,
      project,
      // Backend Payroll model uses `seatNo` (older UI). Map it to "payDays".
      seatNo: payDaysEl?.value || "",
      lastWorkingDay: lastWorkingDayEl?.value || "",
      leaveWithoutPay: Number(lwpEl?.value || 0),
      // Keep `exitDate` for compatibility (use same as lastWorkingDay).
      exitDate: lastWorkingDayEl?.value || "",
    });
  });

  try {
    const res = await fetch(`${API_BASE}/payroll`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payrollData)
    });

    const result = await res.json();

    alert("Payroll Data Sent Successfully!");

  } catch (err) {
    console.error(err);
    alert("Error sending data");
  }
}

async function fetchProjectSuggestions() {

  const input = document.getElementById("projectFilter").value;
  const box = document.getElementById("suggestions");

  if (!input) {
    box.innerHTML = "";
    box.style.display = "none";
    return;
  }

  try {
    const res = await fetch(`${API_BASE}/projects?search=${input}`)
    const data = await res.json();

    box.innerHTML = "";
    box.style.display = "block";

    data.forEach(p => {
      const div = document.createElement("div");
      div.classList.add("suggestion-item");

      div.innerText = `${p.projectName} (${p.projectCode})`;

      div.onclick = () => {
        document.getElementById("projectFilter").value = p.projectName;
        box.innerHTML = "";
        box.style.display = "none";
        loadEmployees(); // auto load after selection
      };

      box.appendChild(div);
    });

  } catch (err) {
    console.error(err);
    box.style.display = "none";
  }
}

function addHRSpoc() {
  const container = document.getElementById("hrSpocContainer");

  const div = document.createElement("div");
  div.classList.add("hrSpoc-row");

  div.innerHTML = `
    <select name="hrSpoc[]" class="hrSpocSelect">
      <option value="">Select HR SPOC</option>
    </select>
    <button type="button" class="remove-btn" onclick="removeHRSpoc(this)">−</button>
  `;

  container.appendChild(div);

  // Populate the new dropdown with HR user emails
  if (typeof populateAllSpocDropdowns === "function") {
    populateAllSpocDropdowns();
  }

  toggleRemoveButtons();
}

function removeHRSpoc(button) {
  button.parentElement.remove();
  toggleRemoveButtons();
}

// ✅ Show remove only if more than 1 row
function toggleRemoveButtons() {
  const rows = document.querySelectorAll(".hrSpoc-row");

  rows.forEach((row) => {
    const btn = row.querySelector(".remove-btn");
    if (!btn) return;

    if (rows.length > 1) {
      btn.style.display = "inline-block";
    } else {
      btn.style.display = "none";
    }
  });
}

// Run once on load
window.addEventListener("DOMContentLoaded", toggleRemoveButtons);


function goToProjects() {
  window.location.href = "projects.html";
}

function goToOnboarding() {
  window.location.href = "/employee-info";
}

function goToOffers() {
  window.location.href = "offers.html";
}



async function loadDashboardCounts() {
  try {
    const token = localStorage.getItem("token");

    const res = await fetch(`${API_BASE}/dashboard/stats`, {
      headers: {
        "Authorization": `Bearer ${token}`
      }
    });

    const data = await res.json();

    document.getElementById("projectCount").textContent = data.totalProjects || 0;
    document.getElementById("onboardingCount").textContent = data.totalOnboarding || 0;
    document.getElementById("offerCount").textContent = data.totalOffers || 0;

  } catch (err) {
    console.error("Dashboard stats error:", err);
  }
}


async function loadRecentEmployees() {
  try {
    const token = localStorage.getItem("token");

    const res = await fetch(`${API_BASE}/onboarding/recent`, {
      headers: {
        "Authorization": `Bearer ${token}`
      }
    });

    const employees = await res.json();

    const container = document.getElementById("recentEmployeesContainer");
    container.innerHTML = "";

    employees
      .filter(emp => emp.status === "sent to respective department")
      .forEach(emp => {
        const initials = emp.name.split(" ").map(n => n[0]).join("");

        container.innerHTML += `
          <div class="employee-item">
            <div class="emp-main">
              <span class="emp-avatar">${initials}</span>
              <div>
                <div class="emp-name">${emp.name}</div>
                <div class="emp-role">${emp.designation}</div>
              </div>
            </div>
            <span class="emp-status">${emp.status}</span>
          </div>
        `;
      });

  } catch (err) {
    console.error("Recent employees error:", err);
  }
}

async function downloadExcel() {
  const selectedMonth = document.getElementById("monthFilter").value;
  const selectedProject = document.getElementById("projectFilter").value;

  try {
    const res = await fetch(`${API_BASE}/payroll/export-excel`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        month: selectedMonth,
        project: selectedProject
      })
    });

    if (!res.ok) {
      const errorData = await res.json();
      throw new Error(errorData.message || "Excel generation failed");
    }

    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.download = `payroll-${selectedMonth}.xlsx`;
    a.click();
    window.URL.revokeObjectURL(url);
  } catch (err) {
    console.error(err);
    alert("Error: " + err.message);
  }
}

async function applyFilters() {
  const month = document.getElementById("monthFilter").value;
  const project = document.getElementById("projectFilter").value;

  const table = document.querySelector("#payrollTable tbody");
  table.innerHTML = "";

  try {
    const res = await fetch(`${API_BASE}/payroll/data?month=${month}&project=${encodeURIComponent(project)}`);
    const data = await res.json();

    if (data.length === 0) {
      table.innerHTML = `<tr><td colspan="6" style="text-align: center;">No stored payroll records found for this filter combination</td></tr>`;
      return;
    }

    data.forEach(emp => {
      const row = document.createElement("tr");
      // Read-only view for existing payrolls
      row.innerHTML = `
        <td>${emp.name || ""}</td>
        <td>${emp.project || ""}</td>
        <td><input type="text" class="seat" value="${emp.seatNo || ''}" readonly></td>
        <td><input type="date" class="lastDay" value="${emp.lastWorkingDay || ''}" readonly></td>
        <td><input type="number" class="lwp" value="${emp.leaveWithoutPay || 0}" readonly></td>
        <td><input type="date" class="exitDate" value="${emp.exitDate || ''}" readonly></td>
      `;
      table.appendChild(row);
    });
  } catch (err) {
    console.error(err);
    alert("Error fetching payroll data");
  }
}

function goToProfile() {
  window.location.href = "/profile";
}

document.addEventListener("DOMContentLoaded", () => {
  const profNameEl = document.getElementById("profileName");
  const profEmailEl = document.getElementById("profileEmail");
  if (profNameEl) profNameEl.innerText = localStorage.getItem("adminName") || "";
  if (profEmailEl) profEmailEl.innerText = localStorage.getItem("adminEmail") || "";

  // Auto-render project code table if it exists on the current page
  if (typeof renderProjectCodeTable === "function") {
    renderProjectCodeTable();
  }
});
// Sent to Payroll - pushes employee data to localStorage for Monthly Payroll Input page
function sentToPayroll(employeeName, project, employeeCode) {
  const entries = JSON.parse(localStorage.getItem('payrollEntries') || '[]');

  // Check if already added
  const exists = entries.find(e =>
    e.employeeName === employeeName && e.project === project && e.employeeCode === employeeCode
  );
  if (exists) {
    alert('This employee is already added to the Payroll Input table.');
    return;
  }

  entries.push({
    employeeName: employeeName,
    project: project,
    employeeCode: employeeCode,
    payDay: '',
    leavesWithoutPay: '',
    lastWorkingDay: ''
  });

  localStorage.setItem('payrollEntries', JSON.stringify(entries));
  alert('✅ Employee sent to Monthly Payroll Input successfully!');
}

/**
 * Global helper for auto-fitting Excel columns based on content length.
 * @param {Object} worksheet - The SheetJS worksheet object.
 * @param {Array} data - The array of objects used to create the sheet.
 */
window.autoFitExcelColumns = function (worksheet, data) {
  if (!data || !data.length) return;
  const objectMaxLength = [];
  const keys = Object.keys(data[0]);

  // Start with header lengths
  keys.forEach((key, i) => {
    objectMaxLength[i] = String(key).length;
  });

  // Check each row for longer values
  data.forEach((row) => {
    keys.forEach((key, i) => {
      const val = row[key] ? String(row[key]) : "";
      if (val.length > objectMaxLength[i]) {
        objectMaxLength[i] = val.length;
      }
    });
  });

  // Apply column widths with a bit of padding (+2)
  worksheet['!cols'] = objectMaxLength.map((w) => ({ wch: w + 2 }));
};
