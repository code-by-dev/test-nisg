# Monthly CTC Fix - Complete Implementation

## Problem
Monthly CTC was being saved **separately for each month** in attendance records, causing:
- Data duplication  
- Potential overwrites
- Inconsistency across months
- Deviation from the intended "set once" model (OnboardingSubmission)

## Solution
CTC is now stored **once** in OnboardingSubmission (during employee onboarding) and **fetched for display** in all months without being saved in attendance records.

---

## Implementation Details

### 1. Backend Model Changes

**File:** `Backend/src/models/Attendance.js`

```diff
const attendanceRecordSchema = new mongoose.Schema({
  employeeCode: { type: String, required: true },
  employeeName: String,
  payday: Number,
  lop: Number,
  remark: String,
  hrSpoc: String,
- monthlyCtc: String,  // ❌ REMOVED
  savedAt: { type: Date, default: Date.now },
  savedBy: String
});
```

**Impact:** Attendance collection no longer stores CTC

---

### 2. Backend Route Changes

**File:** `Backend/src/routes/attendanceRoutes.js`

#### POST /api/attendance/save
```javascript
// Create new record - NO monthlyCtc field saved
const recordItems = records.map(r => ({
  employeeCode: r.employeeCode,
  employeeName: r.employeeName,
  payday: Number(r.payday),
  lop: Number(r.lop),
  remark: r.remark || "",
  hrSpoc: r.hrSpoc || "",
  savedBy: r.savedBy || "Admin",
  savedAt: new Date()
  // monthlyCtc is NOT saved
}));
```

**Impact:** Only saves payday, LOP, remark, hrSpoc (not CTC)

#### GET /api/attendance
```javascript
// Fetch CTC from OnboardingSubmission
const onboarding = await OnboardingSubmission.findOne({
  employeeCode: record.employeeCode,
  $or: [
    { projectCode: projectId },
    { projectCode: projectId.toUpperCase() },
    { projectCode: projectId.toLowerCase() }
  ]
}).lean();

// Add CTC to response
record.monthlyCtc = onboarding.monthlyCTC || onboarding.ctc || '';
```

**Impact:** Same CTC value returned for all months (from OnboardingSubmission)

---

### 3. Frontend Changes

**File:** `frontend/monthlyPayrollInput.html`

#### Change 1: enableRowEditing() - Don't enable CTC
```javascript
// BEFORE: Enabled monthlyCtc
row.querySelectorAll('input[name="payDays"], input[name="noofLeaveswopay"], 
                     input[name="monthlyCtc"], input[name="hrSpoc"], 
                     input[name="remark"]').forEach(input => {
  input.disabled = false;
});

// AFTER: EXCLUDE monthlyCtc - it stays disabled
row.querySelectorAll('input[name="payDays"], input[name="noofLeaveswopay"], 
                     input[name="hrSpoc"], input[name="remark"]').forEach(input => {
  input.disabled = false;
});
```

#### Change 2: saveAllAttendance() - Don't send CTC
```javascript
// BEFORE: Included monthlyCtc in payload
records.push({
  employeeCode: employeeCode,
  employeeName: name,
  payday: Number(payDay),
  lop: Number(lwp),
  monthlyCtc: monthlyCtc,  // ❌ Was being sent
  remark: remark,
  hrSpoc: hrSpoc,
  savedBy: "Admin"
});

// AFTER: CTC NOT sent in payload
records.push({
  employeeCode: employeeCode,
  employeeName: name,
  payday: Number(payDay),
  lop: Number(lwp),
  remark: remark,
  hrSpoc: hrSpoc,
  savedBy: "Admin"
  // monthlyCtc is NOT sent
});
```

#### Change 3: Re-disable after save - Exclude CTC
```javascript
// BEFORE: Re-disabled monthlyCtc
row.querySelectorAll('input[name="payDays"], input[name="noofLeaveswopay"], 
                     input[name="monthlyCtc"], input[name="hrSpoc"], 
                     input[name="remark"]').forEach(input => {
  input.disabled = true;
});

// AFTER: Exclude monthlyCtc (it was never enabled)
row.querySelectorAll('input[name="payDays"], input[name="noofLeaveswopay"], 
                     input[name="hrSpoc"], input[name="remark"]').forEach(input => {
  input.disabled = true;
});
```

**Impact:** CTC is read-only, never sent in save requests

---

## Data Flow

### Example: Employee John, Project X

**Setup (Onboarding)**
```
Year 1: John onboarded with CTC = $50,000
  ↓
  Stored in OnboardingSubmission.monthlyCTC = $50,000
  ✅ CTC locked forever
```

**Monthly Usage (Any Month)**
```
Year 2, January:
  Frontend: GET /api/attendance?projectId=X&month=January&year=2024
  
  Backend:
    1. Find attendance records for Jan 2024
    2. For John: Look up OnboardingSubmission
    3. Get monthlyCTC = $50,000
    4. Return record with monthlyCtc: $50,000
  
  Frontend: Display CTC=$50,000 (disabled, read-only)
  User: Can edit payday/LOP/remark (NOT CTC)
  User: Clicks Save All → Sends payload (payday, LOP, remark - NO CTC)
  Backend: Saves only non-CTC fields
  ✅ CTC remains $50,000 in OnboardingSubmission

Year 2, February:
  Repeat above process
  CTC=$50,000 shown (same value, from OnboardingSubmission)
  
Year 2, March:
  Same CTC=$50,000
  ... (all months show same CTC)
```

---

## Benefits

| Aspect | Before | After |
|--------|--------|-------|
| **CTC Storage** | Saved in each month's attendance | Stored once in OnboardingSubmission |
| **CTC Updates** | Could be changed month to month | Cannot be changed (read-only) |
| **Data Duplication** | CTC duplicated for each month | Single source of truth |
| **Consistency** | Different values per month possible | Same value guaranteed |
| **Risk** | Accidental overwrites possible | Impossible (not saved) |

---

## Testing

### Test 1: First Time Viewing Attendance
```
1. Open Monthly Payroll → Attendance
2. Select May, Project X
3. View Employee John
✅ CTC=$50,000 (from OnboardingSubmission)
✅ CTC field is DISABLED (grayed out)
```

### Test 2: Try to Modify CTC
```
1. Click "Update" button
2. Other fields become editable (payday, LOP, etc.)
✅ CTC field REMAINS DISABLED
❌ Cannot edit CTC
```

### Test 3: Save and Check Next Month
```
1. Edit payday to 22, save
2. Switch to June
✅ CTC=$50,000 (same as May)
✅ Still disabled
```

### Test 4: Consistency Across All Months
```
Scenario: Check 5 different months for same employee
✅ Jan: CTC=$50,000
✅ Feb: CTC=$50,000
✅ Mar: CTC=$50,000
✅ Apr: CTC=$50,000
✅ May: CTC=$50,000
All show same value from OnboardingSubmission
```

---

## Deployment

### Prerequisites
- Restart backend server (to load updated attendance routes)
- Frontend auto-refreshes on browser reload

### Database Migration
**NOT required** - Only POST payload and in-memory behavior changes

### Backward Compatibility
- Existing CTC values in OnboardingSubmission are used
- Existing attendance records (with old monthlyCtc) still work during read
- New attendance records created after fix won't have monthlyCtc field

---

## Files Modified

| File | Changes | Status |
|------|---------|--------|
| `Backend/src/models/Attendance.js` | Removed `monthlyCtc` field | ✅ Complete |
| `Backend/src/routes/attendanceRoutes.js` | Updated POST/GET logic | ✅ Complete |
| `frontend/monthlyPayrollInput.html` | Updated enableRowEditing, saveAllAttendance | ✅ Complete |

---

## Summary

✅ **CTC set once** during employee onboarding  
✅ **CTC displayed same** across all months  
✅ **CTC never saved** in attendance records  
✅ **CTC impossible to edit** in attendance view  
✅ **Single source of truth** in OnboardingSubmission  

**Status: Ready for Production**
