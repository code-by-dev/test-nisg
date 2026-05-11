# File Upload API Documentation

## Overview
Secure file upload system for NISG HR application with JWT authentication, role-based access control, and comprehensive security measures.

---

## Base URL
```
https://saral.nisg.org/api/files
```

## Authentication
All endpoints require JWT token in Authorization header:
```
Authorization: Bearer <JWT_TOKEN>
```

---

## 1. Upload File

**Endpoint:** `POST /upload`

**Authentication:** Required (HR/HR Admin only)

**Content-Type:** `multipart/form-data`

### Request Parameters

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| file | file | Yes | Uploaded file (PDF, DOC, DOCX, JPG, PNG) |
| category | string | No | File category (resume, profile, work_order, etc.) |
| relatedEntityType | string | No | Entity type (User, JobApplication, etc.) |
| relatedEntityId | string | No | ID of related entity |
| allowedRoles | array | No | Roles with access to file |
| notes | string | No | Additional notes (max 1000 chars) |

### Request Example

```bash
curl -X POST https://saral.nisg.org/api/files/upload \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -F "file=@resume.pdf" \
  -F "category=resume" \
  -F "notes=Employee resume for John Doe"
```

### Response

**Success (201):**
```json
{
  "success": true,
  "message": "File uploaded successfully",
  "data": {
    "fileId": "550e8400-e29b-41d4-a716-446655440000",
    "originalFileName": "resume.pdf",
    "fileType": "pdf",
    "fileSize": 245120,
    "fileSizeReadable": "239.38 KB",
    "category": "resume",
    "status": "active",
    "uploadedAt": "2024-01-15T10:30:00Z",
    "scanStatus": "pending",
    "_id": "507f1f77bcf86cd799439011"
  }
}
```

**Error (400 - Invalid File):**
```json
{
  "success": false,
  "message": "File validation failed",
  "errors": ["File size exceeds 5MB limit"]
}
```

**Error (403 - Unauthorized Role):**
```json
{
  "success": false,
  "message": "Access denied. Required roles: HR Admin, HR User"
}
```

### File Constraints

| Constraint | Value |
|-----------|-------|
| Max File Size | 5 MB |
| Allowed Types | PDF, DOC, DOCX, JPG, PNG |
| Max Filename Length | 255 characters |
| Upload Rate Limit | 20 uploads per hour |
| Concurrent Uploads | 1 file per request |

---

## 2. Download File

**Endpoint:** `GET /download/:fileId`

**Authentication:** Required

**Rate Limit:** 100 downloads per hour

### Request Parameters

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| fileId | string | Yes | File ID (path parameter) |

### Request Example

```bash
curl -X GET https://saral.nisg.org/api/files/download/550e8400-e29b-41d4-a716-446655440000 \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -o resume.pdf
```

### Response

**Success (200):**
Downloads the file directly. Response headers:
```
Content-Disposition: attachment; filename="resume.pdf"
Content-Type: application/pdf
X-Content-Type-Options: nosniff
```

**Error (404 - File Not Found):**
```json
{
  "success": false,
  "message": "File not found or deleted"
}
```

**Error (403 - Access Denied):**
```json
{
  "success": false,
  "message": "Access denied to this file"
}
```

**Error (400 - Integrity Check Failed):**
```json
{
  "success": false,
  "message": "File integrity check failed"
}
```

### Features

- ✅ Access control verification
- ✅ File integrity check (SHA256 hash)
- ✅ Download logging and tracking
- ✅ Security headers applied
- ✅ Rate limiting per IP

---

## 3. Get File Details

**Endpoint:** `GET /details/:fileId`

**Authentication:** Required

### Request Parameters

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| fileId | string | Yes | File ID (path parameter) |

### Request Example

```bash
curl -X GET https://saral.nisg.org/api/files/details/550e8400-e29b-41d4-a716-446655440000 \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

### Response

**Success (200):**
```json
{
  "success": true,
  "data": {
    "fileId": "550e8400-e29b-41d4-a716-446655440000",
    "originalFileName": "resume.pdf",
    "fileType": "pdf",
    "fileSize": 245120,
    "fileSizeReadable": "239.38 KB",
    "category": "resume",
    "uploadedAt": "2024-01-15T10:30:00Z",
    "uploadedBy": "John Doe",
    "uploadedByEmail": "john@example.com",
    "downloadCount": 5,
    "status": "active",
    "scanStatus": "clean",
    "notes": "Employee resume"
  }
}
```

---

## 4. List User's Files

**Endpoint:** `GET /my-files`

**Authentication:** Required

### Query Parameters

| Parameter | Type | Required | Default | Description |
|-----------|------|----------|---------|-------------|
| category | string | No | - | Filter by category |
| limit | number | No | 50 | Results per page |
| skip | number | No | 0 | Results to skip |

### Request Example

```bash
curl "https://saral.nisg.org/api/files/my-files?category=resume&limit=10&skip=0" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

### Response

**Success (200):**
```json
{
  "success": true,
  "data": [
    {
      "fileId": "550e8400-e29b-41d4-a716-446655440000",
      "originalFileName": "resume.pdf",
      "fileType": "pdf",
      "fileSize": 245120,
      "fileSizeReadable": "239.38 KB",
      "category": "resume",
      "createdAt": "2024-01-15T10:30:00Z",
      "downloadCount": 5,
      "status": "active"
    }
  ],
  "pagination": {
    "total": 15,
    "limit": 10,
    "skip": 0,
    "pages": 2
  }
}
```

---

## 5. Get File Statistics

**Endpoint:** `GET /statistics`

**Authentication:** Required

### Request Example

```bash
curl https://saral.nisg.org/api/files/statistics \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

### Response

**Success (200):**
```json
{
  "success": true,
  "data": {
    "totalFiles": 25,
    "byCategory": [
      { "_id": "resume", "count": 10 },
      { "_id": "profile", "count": 5 },
      { "_id": "work_order", "count": 10 }
    ],
    "totalSize": [
      { "_id": null, "total": 5242880 }
    ],
    "totalDownloads": [
      { "_id": null, "total": 150 }
    ],
    "recentFiles": [
      {
        "fileId": "550e8400-e29b-41d4-a716-446655440000",
        "originalFileName": "latest_resume.pdf",
        "createdAt": "2024-01-15T10:30:00Z"
      }
    ]
  }
}
```

---

## 6. Delete File

**Endpoint:** `DELETE /:fileId`

**Authentication:** Required (Owner or HR Admin)

### Request Parameters

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| fileId | string | Yes | File ID (path parameter) |

### Request Example

```bash
curl -X DELETE https://saral.nisg.org/api/files/550e8400-e29b-41d4-a716-446655440000 \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

### Response

**Success (200):**
```json
{
  "success": true,
  "message": "File deleted successfully"
}
```

**Error (403 - Unauthorized):**
```json
{
  "success": false,
  "message": "Only file owner or HR Admin can delete this file"
}
```

### Features

- ✅ Soft delete (file marked as deleted, preserved in DB)
- ✅ Physical file removal from disk
- ✅ Owner or HR Admin only
- ✅ Deletion audit trail

---

## 7. List All Files (Admin Only)

**Endpoint:** `GET /admin/all-files`

**Authentication:** Required (HR Admin only)

### Query Parameters

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| category | string | No | Filter by category |
| status | string | No | Filter by status (active, archived, deleted, all) |
| uploadedBy | string | No | Filter by user ID |
| limit | number | No | Results per page (default: 50) |
| skip | number | No | Results to skip (default: 0) |

### Request Example

```bash
curl "https://saral.nisg.org/api/files/admin/all-files?status=active&limit=50" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

### Response

**Success (200):**
```json
{
  "success": true,
  "data": [
    {
      "fileId": "550e8400-e29b-41d4-a716-446655440000",
      "originalFileName": "resume.pdf",
      "fileType": "pdf",
      "fileSize": 245120,
      "uploadedByName": "John Doe",
      "uploadedByEmail": "john@example.com",
      "category": "resume",
      "createdAt": "2024-01-15T10:30:00Z",
      "downloadCount": 5,
      "status": "active",
      "scanStatus": "clean"
    }
  ],
  "pagination": {
    "total": 250,
    "limit": 50,
    "skip": 0,
    "pages": 5
  }
}
```

---

## Error Handling

### Common Error Codes

| Code | Message | Description |
|------|---------|-------------|
| 400 | Bad Request | Invalid parameters or validation failed |
| 401 | Unauthorized | Missing or invalid JWT token |
| 403 | Forbidden | User lacks required permissions |
| 404 | Not Found | File or resource not found |
| 413 | Payload Too Large | File size exceeds limit |
| 415 | Unsupported Media Type | Invalid content type |
| 429 | Too Many Requests | Rate limit exceeded |
| 500 | Internal Server Error | Server error |

### Error Response Format

```json
{
  "success": false,
  "message": "Error description",
  "error": "Additional error details (optional)"
}
```

---

## Security Features

### File Validation
- ✅ File extension validation
- ✅ MIME type verification
- ✅ File size limits
- ✅ Path traversal prevention
- ✅ Executable file blocking

### Access Control
- ✅ JWT authentication
- ✅ Role-based permissions (HR/HR Admin)
- ✅ File ownership verification
- ✅ User-specific access lists
- ✅ Admin override capability

### Data Protection
- ✅ SHA256 file integrity hashing
- ✅ Soft deletion (audit trail)
- ✅ Access logging and tracking
- ✅ Download history
- ✅ IP address logging

### Rate Limiting
- ✅ Upload limit: 20 per hour per IP
- ✅ Download limit: 100 per hour per IP
- ✅ Auth attempt limit: 5 per 15 min
- ✅ General API limit: 100 per 15 min

### Security Headers
- ✅ Content-Type validation (nosniff)
- ✅ Content-Security-Policy
- ✅ X-Frame-Options: DENY
- ✅ HSTS for HTTPS enforcement
- ✅ Helmet security headers

---

## File Categories

Available file categories:
- `resume` - Resume/CV documents
- `profile` - Profile documents
- `work_order` - Work orders
- `offer_letter` - Offer letters
- `project_document` - Project documents
- `onboarding` - Onboarding documents
- `other` - Miscellaneous

---

## Rate Limiting Response Headers

When rate limited, responses include:
```
RateLimit-Limit: 100
RateLimit-Remaining: 45
RateLimit-Reset: 1663856400
```

---

## Examples

### Upload Resume
```bash
curl -X POST https://saral.nisg.org/api/files/upload \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..." \
  -F "file=@resume.pdf" \
  -F "category=resume" \
  -F "relatedEntityType=User" \
  -F "relatedEntityId=507f1f77bcf86cd799439011"
```

### Download File
```bash
curl -X GET https://saral.nisg.org/api/files/download/550e8400-e29b-41d4-a716-446655440000 \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..." \
  --output resume.pdf
```

### List Files
```bash
curl https://saral.nisg.org/api/files/my-files?category=resume \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
```

### Delete File
```bash
curl -X DELETE https://saral.nisg.org/api/files/550e8400-e29b-41d4-a716-446655440000 \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
```

---

## Support & Documentation

- **API Base URL**: https://saral.nisg.org/api
- **JWT Secret**: Store securely in environment
- **Upload Directory**: `/var/data/nisg-hr-uploads`
- **Max File Size**: 5 MB
- **Allowed Types**: PDF, DOC, DOCX, JPG, PNG

For technical support, contact the development team.
