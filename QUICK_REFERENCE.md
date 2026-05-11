# File Upload System - Quick Reference Guide

## 🚀 Quick Start (5 minutes)

### 1. Install & Setup
```bash
cd Backend
npm install
cp .env.example .env
mkdir -p uploads/{resume,profile,work_order,offer_letter,project_document,onboarding}
npm run dev
```

### 2. Test Upload
```bash
# Get JWT token first from /api/auth/login
TOKEN="your-jwt-token"

# Upload
curl -X POST http://localhost:5000/api/files/upload \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@resume.pdf" \
  -F "category=resume"

# Response:
# {
#   "success": true,
#   "data": { "fileId": "550e8400-...", ... }
# }
```

### 3. List Files
```bash
curl http://localhost:5000/api/files/my-files \
  -H "Authorization: Bearer $TOKEN"
```

### 4. Download File
```bash
curl http://localhost:5000/api/files/download/550e8400-... \
  -H "Authorization: Bearer $TOKEN" \
  -o resume.pdf
```

---

## 📁 File Structure

```
Backend/
├── src/
│   ├── config/
│   │   └── multer.js           ← File upload config
│   ├── controllers/
│   │   └── fileController.js   ← Upload/download/delete logic
│   ├── middleware/
│   │   ├── auth.js             ← JWT auth
│   │   ├── authorizeRole.js    ← Role check
│   │   └── security.js         ← Security middleware
│   ├── models/
│   │   └── FileUpload.js       ← Database schema
│   ├── routes/
│   │   └── fileRoutes.js       ← API endpoints
│   └── app.js                  ← Express setup
└── uploads/
    ├── resume/
    ├── profile/
    ├── work_order/
    ├── offer_letter/
    ├── project_document/
    └── onboarding/
```

---

## 🔌 API Endpoints

### Upload (HR only)
```bash
POST /api/files/upload
Body: multipart/form-data
  - file (required)
  - category (optional: resume, profile, etc.)
  - notes (optional)
```

### Download
```bash
GET /api/files/download/:fileId
Returns: File with proper MIME type
```

### Details
```bash
GET /api/files/details/:fileId
Returns: File metadata
```

### List User Files
```bash
GET /api/files/my-files?category=resume&limit=10
Returns: Paginated file list
```

### Statistics
```bash
GET /api/files/statistics
Returns: User's file stats
```

### Admin: List All
```bash
GET /api/files/admin/all-files?status=active
Returns: All files (HR Admin only)
```

### Delete
```bash
DELETE /api/files/:fileId
Soft deletes file (preserves in DB)
```

---

## 🔐 Authentication

All protected endpoints require:
```
Authorization: Bearer <JWT_TOKEN>
```

Get token from: `/api/auth/login`

---

## 📊 File Constraints

| Constraint | Value |
|-----------|-------|
| Max Size | 5 MB |
| Allowed Types | PDF, DOC, DOCX, JPG, PNG |
| Upload Limit | 20 per hour per IP |
| Download Limit | 100 per hour per IP |
| Naming | UUID_TIMESTAMP.ext |

---

## 🚀 Production Deploy

### Quick Nginx Config
```nginx
location /api/files/upload {
    limit_req zone=upload_limit burst=3;
    proxy_pass http://127.0.0.1:5000;
}

location /api/files/download/:id {
    limit_req zone=download_limit burst=5;
    proxy_pass http://127.0.0.1:5000;
}
```

### PM2 Start
```bash
pm2 start ecosystem.config.js
pm2 save
pm2 startup
```

### MongoDB Index
```javascript
db.fileUploads.createIndex({ uploadedBy: 1, createdAt: -1 });
db.fileUploads.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
```

---

## 🔍 Debugging

### Check Logs
```bash
pm2 logs
tail -f /var/log/nisg-hr/error.log
```

### Test Upload
```bash
curl -X POST http://localhost:5000/api/files/upload \
  -H "Authorization: Bearer TOKEN" \
  -F "file=@test.pdf" \
  -F "category=resume" \
  -v
```

### Check File Permissions
```bash
ls -la /var/data/nisg-hr-uploads/
```

### Restart Services
```bash
pm2 restart all
sudo systemctl restart nginx
```

---

## 🔑 Environment Variables

**Critical:**
```env
NODE_ENV=production
JWT_SECRET=your-super-secret-key
MONGO_URI=mongodb://localhost:27017/nisg-hr
MAX_FILE_SIZE=5242880
UPLOAD_DIR=/var/data/nisg-hr-uploads
```

**Optional:**
```env
FRONTEND_URL=https://saral.nisg.org
CORS_ORIGINS=https://saral.nisg.org
LOG_LEVEL=info
FILE_RETENTION_DAYS=0
```

---

## 📝 Common Tasks

### Add New File Category
1. Edit `Backend/src/models/FileUpload.js` enum
2. Create directory: `mkdir -p uploads/new_category`
3. Update routes if needed
4. Update `.env.example`

### Change Max File Size
```env
MAX_FILE_SIZE=10485760  # 10MB
```

### Add New Allowed File Type
1. Edit `Backend/src/config/multer.js`
2. Add to ALLOWED_FILE_TYPES object
3. Add MIME type mapping
4. Update FileUpload model enum

### Enable Malware Scanning
```env
ENABLE_VIRUS_SCAN=true
MALWARE_API_URL=https://scan-api.example.com
MALWARE_API_KEY=your-api-key
```

---

## 🔒 Security Checklist

- [ ] Change JWT_SECRET in .env
- [ ] Use HTTPS/SSL in production
- [ ] Set proper file permissions (755)
- [ ] Enable rate limiting
- [ ] Configure firewall rules
- [ ] Test access control
- [ ] Setup backups
- [ ] Monitor logs
- [ ] Review CORS origins
- [ ] Test edge cases

---

## 📊 Database Schema

```javascript
FileUpload: {
  fileId: String,           // UUID
  originalFileName: String,
  storedFileName: String,   // UUID_TIMESTAMP.ext
  fileType: String,         // pdf, doc, jpg, etc.
  fileSize: Number,         // bytes
  uploadedBy: ObjectId,     // User ID
  category: String,         // resume, profile, etc.
  status: String,           // active, deleted
  scanStatus: String,       // pending, clean, infected
  downloadCount: Number,
  createdAt: Date,
  updatedAt: Date,
  ... (30+ total fields)
}
```

---

## 🆘 Error Messages & Solutions

| Error | Cause | Solution |
|-------|-------|----------|
| "File too large" | >5MB | Compress file |
| "Invalid file type" | Not PDF/DOC/JPG | Use allowed type |
| "Access denied" | Not HR/Admin | Check role |
| "Too many requests" | Rate limit hit | Wait 1 hour |
| "Token expired" | JWT invalid | Get new token |
| "File not found" | Deleted/missing | Check fileId |

---

## 📞 Support Resources

- **Full Documentation**: See `FILE_UPLOAD_SYSTEM_README.md`
- **API Reference**: See `FILE_UPLOAD_API.md`
- **Deployment Guide**: See `PRODUCTION_DEPLOYMENT_GUIDE.md`
- **Implementation Details**: See `IMPLEMENTATION_SUMMARY.md`
- **GitHub Issues**: Check project repo

---

## 💡 Tips & Tricks

### Batch Upload via Script
```bash
for file in *.pdf; do
  curl -X POST http://localhost:5000/api/files/upload \
    -H "Authorization: Bearer $TOKEN" \
    -F "file=@$file" \
    -F "category=resume"
done
```

### Monitor File Size Growth
```bash
du -sh /var/data/nisg-hr-uploads/
du -sh /var/data/nisg-hr-uploads/*/
```

### Export File List to CSV
```bash
curl http://localhost:5000/api/files/my-files \
  -H "Authorization: Bearer $TOKEN" | jq -r '.data[] | [.fileId, .originalFileName, .fileSize] | @csv'
```

### Backup All Files
```bash
tar -czf backup_$(date +%Y%m%d).tar.gz /var/data/nisg-hr-uploads/
mongodump --db nisg-hr-production --out backup_$(date +%Y%m%d)
```

---

## ⚡ Performance Tips

1. **Use PNG for small images** (better compression than JPG for UI)
2. **Compress PDFs** before upload (reduce from 10MB to 2MB)
3. **Monitor disk space** regularly
4. **Check MongoDB indexes** are created
5. **Enable Gzip** compression in Nginx
6. **Use PM2 cluster mode** for multi-core servers
7. **Set appropriate limits** based on your infrastructure

---

## 📱 Testing with REST Clients

### Postman
1. Create new request: POST
2. URL: `http://localhost:5000/api/files/upload`
3. Authorization tab → Bearer Token
4. Body → form-data
5. Add file field with file

### curl
```bash
curl -X POST http://localhost:5000/api/files/upload \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@test.pdf" \
  -F "category=resume"
```

### HTTPie
```bash
http POST localhost:5000/api/files/upload \
  "Authorization: Bearer $TOKEN" \
  file@test.pdf category=resume
```

---

**Last Updated:** January 15, 2024
**Status:** Production Ready ✅
