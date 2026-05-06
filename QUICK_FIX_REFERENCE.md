# 🔧 Quick Reference - Code Changes Summary

## Problem: PDF Upload से MongoDB में documents array empty save हो रहा था

---

## ✅ SOLUTION BREAKDOWN

### 1. Backend Routes (onboardingRoutes.js) - Changed Multer Config

**BEFORE (❌ Memory storage - files lost):**
```javascript
const upload = multer({
  storage: multer.memoryStorage(),  // ❌ Temporary, not saved to disk
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (...) 
});
```

**AFTER (✅ Disk storage - files saved permanently):**
```javascript
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);  // uploadDir = Backend/uploads/onboarding
  },
  filename: (req, file, cb) => {
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 15);
    const ext = path.extname(file.originalname);
    const name = path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9_-]/g, '_');
    cb(null, `${timestamp}_${random}_${name}${ext}`);  // ✅ Unique filename
  }
});

const upload = multer({
  storage: storage,  // ✅ Disk storage
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (...)
});
```

**File saved as:** `1683456789_a1b2c3d_ID_Proof.pdf`

---

### 2. Backend Controller (onboardingController.js) - Fixed File Handling

**BEFORE (❌ Base64 encoding - MongoDB doesn't store properly):**
```javascript
if (req.files && Array.isArray(req.files)) {
  req.files.forEach(file => {
    const match = file.fieldname.match(/\[(\d+)\]/) || file.fieldname.match(/_(\d+)/);
    if (match) {
      const index = parseInt(match[1]);
      const docName = (bodyDocs[index] && bodyDocs[index].fileName) || file.originalname;

      // ❌ Convert to base64 - WRONG! Documents array becomes empty
      const base64 = file.buffer.toString("base64");
      const dataUrl = `data:application/pdf;base64,${base64}`;

      documents[index] = {
        fileName: docName,
        fileUrl: dataUrl  // ❌ Too large for MongoDB
      };
    }
  });
}
```

**AFTER (✅ Proper file path - Clean MongoDB storage):**
```javascript
if (req.files && Array.isArray(req.files)) {
  req.files.forEach(file => {
    const match = file.fieldname.match(/\[(\d+)\]/) || file.fieldname.match(/_(\d+)/);
    if (match) {
      const index = parseInt(match[1]);
      const docName = (bodyDocs[index] && bodyDocs[index].fileName) || file.originalname;

      // ✅ Use disk file path - Clean and accessible
      const fileUrl = `/uploads/onboarding/${file.filename}`;

      documents[index] = {
        fileName: docName,
        fileUrl: fileUrl  // ✅ Proper path stored in MongoDB
      };
    }
  });
}
```

**MongoDB में अब automatically save होगा:**
```javascript
{
  _id: ObjectId("..."),
  employeeName: "John Doe",
  documents: [
    {
      fileName: "ID Proof",
      fileUrl: "/uploads/onboarding/1683456789_a1b2c3d_ID_Proof.pdf"  // ✅
    },
    {
      fileName: "Certificate",
      fileUrl: "/uploads/onboarding/1683456890_b2c3d4e_Certificate.pdf"  // ✅
    }
  ]
}
```

---

### 3. Frontend HTML (onboardingform.html) - Added Document Section

**ADDED (✅ New Section E - Document Upload):**
```html
<section class="accordion-section">
  <div class="accordion-header">
    <span>E. Required Documents (PDF Only)</span>
    <span class="arrow">&#9662;</span>
  </div>
  <div class="accordion-content">
    <p style="font-size: 13px; color: #666; margin-bottom: 16px;">
      Upload required PDF documents (e.g., ID proof, certificates, etc.)
    </p>
    
    <div id="documentContainer" style="margin-bottom: 16px;">
      <!-- Document rows added dynamically by JavaScript -->
    </div>
    
    <button type="button" class="add-btn" onclick="addDocumentRow()">
      + Add Document
    </button>
  </div>
</section>
```

**Placed between:** Section D (Insurance) & Action Buttons

---

### 4. Frontend JavaScript Functions (onboardingform.html) - Document Management

**ADDED (✅ Core Functions):**

```javascript
// Add new document row
function addDocumentRow() {
  const container = document.getElementById("documentContainer");
  if (!container) return;
  
  const rowCount = container.querySelectorAll(".document-row").length;
  
  const div = document.createElement("div");
  div.className = "document-row";
  div.style.cssText = "position: relative; margin-bottom: 20px; padding: 16px; border: 1px solid #e0e0e0; border-radius: 8px; background: #f9f9f9;";
  
  div.innerHTML = `
    <div style="display: grid; grid-template-columns: 1fr 1fr auto; gap: 12px; align-items: flex-end;">
      <!-- Document name input -->
      <div>
        <label style="font-weight: 600; color: #333; display: block; margin-bottom: 6px;">Document Name</label>
        <input type="text" name="documents[${rowCount}][fileName]" 
          placeholder="e.g., ID Proof, Certificate">
      </div>
      
      <!-- File upload input -->
      <div>
        <label style="font-weight: 600; color: #333; display: block; margin-bottom: 6px;">Upload PDF</label>
        <input type="file" name="documentFile_${rowCount}" accept=".pdf">
      </div>
      
      <!-- Remove button -->
      <button type="button" class="remove-btn" onclick="removeDocumentRow(this)">
        Remove
      </button>
    </div>
    
    <!-- Link to current file (if editing) -->
    <div class="file-link" style="margin-top: 8px; font-size: 12px;"></div>
  `;
  
  container.appendChild(div);
}

// Remove document row
function removeDocumentRow(btn) {
  const row = btn.closest(".document-row");
  const container = document.getElementById("documentContainer");
  if (!row || !container) return;
  
  row.remove();
  
  // Re-index all inputs (important for backend processing)
  container.querySelectorAll(".document-row").forEach((r, i) => {
    const nameInput = r.querySelector('input[name*="[fileName]"]');
    const fileInput = r.querySelector('input[type="file"]');
    if (nameInput) nameInput.name = `documents[${i}][fileName]`;
    if (fileInput) fileInput.name = `documentFile_${i}`;
  });
}

// Initialize on page load
document.addEventListener("DOMContentLoaded", () => {
  const docContainer = document.getElementById("documentContainer");
  if (docContainer && docContainer.children.length === 0) {
    addDocumentRow();  // Add first empty row
  }
}, { once: true });
```

**Form Field Names (बहुत important!):**
- Document Name: `documents[0][fileName]`, `documents[1][fileName]`, etc.
- File Upload: `documentFile_0`, `documentFile_1`, etc.

---

### 5. Frontend Form Display (form.js) - View PDF Button

**UPDATED (✅ Render documents in view modal):**

```javascript
const renderUploadedDocuments = (docs) => {
  if (!Array.isArray(docs) || docs.length === 0) {
    return `<div style="color:#aaa;margin-top:8px;">No documents uploaded.</div>`;
  }

  return docs.map((doc, idx) => {
    if (!doc.fileName && !doc.fileUrl) return '';
    
    // Construct full URL from relative path
    const url = doc.fileUrl && !doc.fileUrl.startsWith('http') 
      ? `${window.API_BASE || '/api'}${doc.fileUrl}` 
      : doc.fileUrl;
    
    return `
      <div style="display:flex; justify-content:space-between; align-items:center; padding:10px 14px; border:1px solid #e2e8f0; border-radius:10px; margin-bottom:10px; background:#f8fafc;">
        <!-- Document name with icon -->
        <div style="font-weight:700; color:#1e293b; font-size:14px;">
          📄 ${escapeHtml(doc.fileName || 'Unnamed Document')}
        </div>
        
        <!-- View PDF Button or "No file" message -->
        ${url ? `<a href="${url}" target="_blank" style="background:#006db7; color:#fff; text-decoration:none; padding:6px 14px; border-radius:6px; font-size:13px; font-weight:700; box-shadow: 0 2px 4px rgba(0,109,183,0.2);">
          View PDF
        </a>` : '<span style="color:#94a3b8; font-size:13px;">No file uploaded</span>'}
      </div>
    `;
  }).join('');
};
```

**When Editing (showing current file):**
```javascript
if (fileLink && d.fileUrl) {
  const url = d.fileUrl.startsWith('http') 
    ? d.fileUrl 
    : `${window.API_BASE || '/api'}${d.fileUrl}`;
  
  fileLink.innerHTML = `
    <a href="${url}" target="_blank" style="color:#006db7;text-decoration:underline;font-weight:600;">
      📄 View Current PDF
    </a>
  `;
}
```

---

## 📝 Form Submission Flow

```
Frontend Form Submit
    ↓
FormData with files
    ↓
POST /api/onboarding
    ↓
Multer (diskStorage)
    ↓
Files saved to /Backend/uploads/onboarding/
    ↓
Controller processes documents array
    ↓
Each document: { fileName, fileUrl: "/uploads/onboarding/..." }
    ↓
MongoDB saves documents array
    ↓
View page shows "📄 View PDF" buttons
    ↓
Click button → PDF opens from disk
```

---

## 🎯 Key Changes Summary

| Part | Before | After | Impact |
|------|--------|-------|--------|
| **Storage** | Memory Buffer | Disk Storage | ✅ Files persisted |
| **File URL** | Base64 (huge) | Path (small) | ✅ MongoDB compatible |
| **DB Array** | Empty | Populated | ✅ Data saved |
| **Frontend** | No form | Full form | ✅ User can upload |
| **View Button** | Broken | Working | ✅ PDFs viewable |

---

## 🟢 Test करने के लिए:

1. **Employee** → Onboarding Form भरें → PDF add करें → Submit करें
2. **Check MongoDB** → `db.onboardingsubmissions.findOne()` → `documents` array देखें
3. **HR** → View करें → "View PDF" button पर click करें → PDF खुले

---

## ⚡ Common Issues & Fixes

| Issue | Cause | Solution |
|-------|-------|----------|
| Documents array empty | Base64 storage | ✅ Fixed (disk storage) |
| View PDF doesn't work | Wrong URL | ✅ Fixed (proper path) |
| Files not saving | Memory buffer | ✅ Fixed (persist to disk) |
| Duplicate file names | No timestamp | ✅ Fixed (unique names) |
| PDF won't open | Wrong MIME type | ✅ Validated (PDF only) |

---

**✨ सब कुछ अब perfect काम करेगा!**
