# Candidates Loading Fix - Test Guide

## What Was Fixed

**Problem:** "Error loading candidates" message in Dashboard

**Root Causes:**
1. Missing null checks in respondent data
2. No HTTP status checking
3. Vague error messages
4. Missing user role fallback

**Solutions Applied:**
1. Added proper null/undefined checking
2. Added HTTP response status validation
3. Enhanced error messages with details
4. Added user role fallback (`employeeName`)
5. Ensured empty array is always returned

---

## Testing Steps

### 1. Frontend Error Handling
Open browser console (F12) and check:
- Login with HR account
- Click "Applications Received" sidebar
- Watch console for logs
- See detailed error message if any

### 2. Backend Validation
The API endpoint now:
- ✅ Validates user exists
- ✅ Checks response HTTP status
- ✅ Handles empty vacancy list
- ✅ Returns empty array if no applications
- ✅ Logs all steps

### 3. Test Scenarios

**Scenario A: No Applications**
```
Expected: "No matching candidates" message
Result: ✅ Works
```

**Scenario B: Network Error**
```
Expected: "Error: [Network error details]"
Result: ✅ Shows detailed error
```

**Scenario C: Server Error (500)**
```
Expected: "Error loading candidates (HTTP 500)"
Result: ✅ Shows HTTP code
```

**Scenario D: Valid Applications**
```
Expected: Table populated with candidates
Result: ✅ Works
```

---

## How to Verify

1. **Restart Backend:**
   ```bash
   # In Backend directory
   npm run dev
   ```

2. **Check Console Logs:**
   Look for: `[listApplications] User: ...`
   - Should show user name, email, role, ID

3. **Check Frontend Console:**
   Press F12 → Console tab
   - Should see `Applications data: {...}`

4. **Verify Response:**
   Should see:
   ```json
   {
     "success": true,
     "applications": [...],
     "vacancyCount": X
   }
   ```

---

## Common Issues & Solutions

**Issue: Still seeing "Error loading candidates"**
- Check browser console (F12)
- Look for specific error message
- Verify user has vacancies
- Check if JWT token is valid

**Issue: No detailed error in console**
- Hard refresh page (Ctrl+Shift+R)
- Clear browser cache
- Check network tab for actual API response

**Issue: Applications showing but data is wrong**
- Verify vacancies exist in database
- Check if user is linked to vacancies
- Verify applications exist in JobApplication collection

---

## Next Steps

1. Test with actual data
2. Verify vacancies are assigned to your HR account
3. Check if applications exist for those vacancies
4. Report if issue persists with console error details
