let currentPage = 1;
const limit = 50;
let totalFiles = 0;

document.addEventListener("DOMContentLoaded", () => {
  // Check auth
  const token = localStorage.getItem("token");
  if (!token) {
    window.location.href = "index.html";
    return;
  }
  
  // Only Admin or System Admin can access File Manager (or whoever is authorized)
  const role = localStorage.getItem("employeeType");
  if (role !== "Admin" && role !== "System Admin" && role !== "HR Admin" && role !== "HR User") {
    alert("You do not have permission to view the File Manager.");
    window.location.href = "dashbboard.html";
    return;
  }

  loadFiles();

  // Event Listeners for filters
  document.getElementById("searchInput").addEventListener("input", debounce(filterTable, 300));
  document.getElementById("categoryFilter").addEventListener("change", loadFiles);
});

function debounce(func, delay) {
  let timeout;
  return function(...args) {
    clearTimeout(timeout);
    timeout = setTimeout(() => func.apply(this, args), delay);
  };
}

async function loadFiles(page = 1) {
  currentPage = page;
  const tbody = document.getElementById("filesTableBody");
  tbody.innerHTML = `<tr><td colspan="6" class="text-center py-4"><div class="spinner-border text-primary spinner-border-sm" role="status"></div> Loading files...</td></tr>`;

  try {
    const category = document.getElementById("categoryFilter").value;
    const token = localStorage.getItem("token");
    
    let url = `/api/files/admin/all-files?limit=${limit}&skip=${(page - 1) * limit}`;
    if (category) url += `&category=${category}`;

    const res = await fetch(url, {
      headers: { "Authorization": `Bearer ${token}` }
    });
    
    const data = await res.json();
    
    if (data.success) {
      renderFiles(data.data);
      updatePagination(data.pagination);
    } else {
      tbody.innerHTML = `<tr><td colspan="6" class="text-center text-danger py-4">Error loading files: ${data.message}</td></tr>`;
    }
  } catch (error) {
    console.error("Error fetching files:", error);
    tbody.innerHTML = `<tr><td colspan="6" class="text-center text-danger py-4">Network error loading files.</td></tr>`;
  }
}

function getFileIcon(mimeType, fileName) {
  const lowerName = (fileName || "").toLowerCase();
  if (lowerName.endsWith(".pdf") || (mimeType && mimeType.includes("pdf"))) return '<i class="fas fa-file-pdf file-icon icon-pdf"></i>';
  if (lowerName.endsWith(".doc") || lowerName.endsWith(".docx") || (mimeType && mimeType.includes("word"))) return '<i class="fas fa-file-word file-icon icon-word"></i>';
  if ((mimeType && mimeType.includes("image")) || lowerName.match(/\.(jpg|jpeg|png|gif)$/)) return '<i class="fas fa-file-image file-icon icon-image"></i>';
  if (lowerName.endsWith(".zip") || lowerName.endsWith(".rar") || (mimeType && mimeType.includes("zip"))) return '<i class="fas fa-file-archive file-icon icon-archive"></i>';
  return '<i class="fas fa-file file-icon icon-default"></i>';
}

function getCategoryBadge(category) {
  const cat = (category || "other").toLowerCase();
  const classes = `badge-category badge-${cat}`;
  
  // Format text (e.g. "work_order" -> "Work Order")
  const text = cat.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  
  return `<span class="${classes}">${text}</span>`;
}

function renderFiles(files) {
  const tbody = document.getElementById("filesTableBody");
  
  if (!files || files.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="text-center py-4 text-muted"><i class="fas fa-folder-open mb-2 d-block fs-3"></i>No files found.</td></tr>`;
    return;
  }

  tbody.innerHTML = files.map(f => {
    const date = new Date(f.createdAt || f.uploadedAt).toLocaleString();
    const uploader = f.uploadedBy ? f.uploadedBy.employeeName || f.uploadedBy.email || "System/Migrated" : "System/Migrated";
    const viewUrl = `/api/files/view/${f.fileId}`;
    const downloadUrl = `/api/files/download/${f.fileId}`;

    return `
      <tr class="file-row">
        <td>
          <div class="file-name-col">
            ${getFileIcon(f.mimeType, f.originalFileName)}
            <span class="file-name-text searchable-name" title="${f.originalFileName}">${f.originalFileName}</span>
          </div>
        </td>
        <td>${getCategoryBadge(f.category)}</td>
        <td>
          <div class="d-flex align-items-center">
            <div class="avatar-sm bg-light rounded-circle d-flex align-items-center justify-content-center me-2 text-primary" style="width:24px; height:24px; font-size:10px;">
              ${uploader.charAt(0).toUpperCase()}
            </div>
            <span class="small text-dark">${uploader}</span>
          </div>
        </td>
        <td>${f.fileSizeReadable || (f.fileSize ? (f.fileSize / 1024).toFixed(1) + ' KB' : 'Unknown')}</td>
        <td class="small">${date}</td>
        <td class="text-end">
          <a href="${viewUrl}" target="_blank" class="action-btn btn-view text-decoration-none" title="View/Open">
            <i class="fas fa-external-link-alt"></i>
          </a>
          <a href="${downloadUrl}" class="action-btn btn-view text-decoration-none ms-1" title="Download">
            <i class="fas fa-download"></i>
          </a>
          <button onclick="deleteFile('${f.fileId}')" class="action-btn btn-delete ms-1" title="Delete">
            <i class="fas fa-trash-alt"></i>
          </button>
        </td>
      </tr>
    `;
  }).join("");
}

function updatePagination(pagination) {
  if (!pagination) return;
  
  const info = document.getElementById("paginationInfo");
  const start = pagination.skip + 1;
  const end = Math.min(pagination.skip + pagination.limit, pagination.total);
  info.textContent = `Showing ${pagination.total > 0 ? start : 0} to ${end} of ${pagination.total} files`;
  
  const controls = document.getElementById("paginationControls");
  const prevDisabled = currentPage <= 1 ? "disabled" : "";
  const nextDisabled = currentPage >= pagination.pages ? "disabled" : "";
  
  controls.innerHTML = `
    <button class="btn btn-sm btn-outline-secondary" onclick="loadFiles(${currentPage - 1})" ${prevDisabled}>Previous</button>
    <button class="btn btn-sm btn-outline-secondary" onclick="loadFiles(${currentPage + 1})" ${nextDisabled}>Next</button>
  `;
}

function filterTable() {
  const searchTerm = document.getElementById("searchInput").value.toLowerCase();
  const rows = document.querySelectorAll(".file-row");
  
  rows.forEach(row => {
    const fileName = row.querySelector(".searchable-name").textContent.toLowerCase();
    if (fileName.includes(searchTerm)) {
      row.style.display = "";
    } else {
      row.style.display = "none";
    }
  });
}

async function deleteFile(fileId) {
  if (!confirm("Are you sure you want to delete this file? This cannot be undone.")) return;
  
  try {
    const token = localStorage.getItem("token");
    const res = await fetch(`/api/files/${fileId}`, {
      method: "DELETE",
      headers: { "Authorization": `Bearer ${token}` }
    });
    
    const data = await res.json();
    if (data.success) {
      // Re-load current page
      loadFiles(currentPage);
    } else {
      alert("Error deleting file: " + data.message);
    }
  } catch (err) {
    alert("Error deleting file. Check console.");
    console.error(err);
  }
}
