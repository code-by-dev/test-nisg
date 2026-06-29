const express = require("express");
const router = express.Router();
const Attendance = require("../models/Attendance");
const OnboardingSubmission = require("../models/OnboardingSubmission");

const normalizeString = (value) => String(value || "").trim();
const escapeRegExp = (value) => String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const normalizeNumericCtc = (value) => {
  const text = String(value || "").trim();
  if (!text) return "";
  return text.replace(/,/g, "").replace(/[^\d.\-]/g, "");
};

const parseLocalDate = (dateStr) => {
  if (!dateStr) return new Date();
  const parts = dateStr.split('-');
  if (parts.length === 3) {
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1;
    const day = parseInt(parts[2], 10);
    return new Date(year, month, day);
  }
  return new Date(dateStr);
};

const getFirstDayOfMonth = (monthName, yearStr) => {
  const monthNames = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];
  const monthIdx = monthNames.findIndex(m => m.toLowerCase() === monthName.toLowerCase());
  const year = parseInt(yearStr);
  if (monthIdx === -1 || isNaN(year)) {
    return new Date();
  }
  return new Date(year, monthIdx, 1);
};

const getMonthsBetween = (startDateStr, endDate) => {
  const start = parseLocalDate(startDateStr);
  const end = new Date(endDate);
  
  start.setDate(1);
  start.setHours(0, 0, 0, 0);
  end.setDate(1);
  end.setHours(0, 0, 0, 0);
  
  const monthNames = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];
  
  const result = [];
  const current = new Date(start);
  
  let iterations = 0;
  while (current <= end && iterations < 120) {
    result.push({
      monthName: monthNames[current.getMonth()],
      year: current.getFullYear().toString()
    });
    current.setMonth(current.getMonth() + 1);
    iterations++;
  }
  
  return result;
};

const getCtcForEmployee = async (employeeCode, queryMonthName, queryYearStr, latestOnboardingCtc) => {
  const attendanceDocs = await Attendance.find({ "records.employeeCode": employeeCode }).lean();
  
  const revisions = [];
  attendanceDocs.forEach(doc => {
    if (doc.records) {
      const rec = doc.records.find(r => r.employeeCode === employeeCode);
      if (rec && rec.revisedFrom) {
        revisions.push({
          oldCtc: rec.oldCtc,
          newCtc: rec.newCtc,
          revisedFrom: rec.revisedFrom
        });
      }
    }
  });

  if (revisions.length === 0) {
    return latestOnboardingCtc;
  }

  revisions.sort((a, b) => parseLocalDate(a.revisedFrom) - parseLocalDate(b.revisedFrom));

  const queryDate = getFirstDayOfMonth(queryMonthName, queryYearStr);
  queryDate.setHours(0, 0, 0, 0);

  for (const rev of revisions) {
    const revWefDate = parseLocalDate(rev.revisedFrom);
    revWefDate.setDate(1);
    revWefDate.setHours(0, 0, 0, 0);
    if (queryDate < revWefDate) {
      return rev.oldCtc;
    }
  }

  const lastRevision = revisions[revisions.length - 1];
  return lastRevision.newCtc || latestOnboardingCtc;
};

// POST save attendance records for a project+month+year (CTC is NOT saved here - it comes from OnboardingSubmission)
router.post("/save", async (req, res) => {
  try {
    const { projectId, projectName, month, year, records, allEmployeeIds } = req.body;

    if (!projectId || !month || !year || !records || !Array.isArray(records)) {
      return res.status(400).json({ error: "Missing required fields or records must be an array" });
    }

    let doc = await Attendance.findOne({ projectId, month, year });

    if (!doc) {
      // Create new document
      const recordItems = records.map(r => ({
        employeeCode: r.employeeCode,
        employeeName: r.employeeName,
        payday: r.payday !== undefined && r.payday !== '' ? Number(r.payday) : undefined,
        lop: r.lop !== undefined && r.lop !== '' ? Number(r.lop) : undefined,
        arrear: r.arrear !== undefined && r.arrear !== '' ? Number(r.arrear) : undefined,
        monthlyCtc: r.monthlyCtc !== undefined && r.monthlyCtc !== '' ? String(r.monthlyCtc) : undefined,
        monthlyRate: r.monthlyRate !== undefined && r.monthlyRate !== '' ? Number(r.monthlyRate) : undefined,
        remark: r.remark || "",
        hrSpoc: r.hrSpoc || "",
        dateOfJoining: r.dateOfJoining || "",
        dateOfResign: r.dateOfResign || "",
        dateOfLeaving: r.dateOfLeaving || "",
        bankHold: r.bankHold || "",
        resignRemarks: r.resignRemarks || "",
        savedBy: r.savedBy || "Admin",
        savedAt: new Date()
        // NOTE: monthlyCtc is NOT saved here - it comes from OnboardingSubmission
      }));

      doc = new Attendance({
        projectId,
        projectName: projectName || "",
        month,
        year,
        records: recordItems
      });

      await doc.save();
    } else {
      // Document exists, update matching records or push new ones

      // Step 1: Wipe records for deselected employees (present in allEmployeeIds but not in selected records)
      if (allEmployeeIds && Array.isArray(allEmployeeIds)) {
        const selectedCodes = records.map(r => r.employeeCode).filter(Boolean);
        const deselectedCodes = allEmployeeIds.filter(code => !selectedCodes.includes(code));
        
        doc.records = doc.records.filter(r => !deselectedCodes.includes(r.employeeCode));
      }

      for (const r of records) {
        const existingRecordIndex = doc.records.findIndex(existing => existing.employeeCode === r.employeeCode);
        if (existingRecordIndex !== -1) {
          // Update existing
          const existing = doc.records[existingRecordIndex];
          existing.employeeName = r.employeeName;
          if (r.payday !== undefined && r.payday !== '') {
            existing.payday = Number(r.payday);
          }
          if (r.lop !== undefined && r.lop !== '') {
            existing.lop = Number(r.lop);
          }
          if (r.arrear !== undefined && r.arrear !== '') {
            existing.arrear = Number(r.arrear);
          }
          if (r.monthlyCtc !== undefined && r.monthlyCtc !== '') {
            existing.monthlyCtc = String(r.monthlyCtc);
          }
          if (r.monthlyRate !== undefined && r.monthlyRate !== '') {
            existing.monthlyRate = Number(r.monthlyRate);
          }
          if ("remark" in r) {
            existing.remark = r.remark || "";
          }
          if ("hrSpoc" in r) {
            existing.hrSpoc = r.hrSpoc || "";
          }
          if ("dateOfJoining" in r) {
            existing.dateOfJoining = r.dateOfJoining || "";
          }
          if ("dateOfResign" in r) {
            existing.dateOfResign = r.dateOfResign || "";
          }
          if ("dateOfLeaving" in r) {
            existing.dateOfLeaving = r.dateOfLeaving || "";
          }
          if ("bankHold" in r) {
            existing.bankHold = r.bankHold || "";
          }
          if ("resignRemarks" in r) {
            existing.resignRemarks = r.resignRemarks || "";
          }
          existing.savedBy = r.savedBy || "Admin";
          existing.savedAt = new Date();
        } else {
          // Insert new
          doc.records.push({
            employeeCode: r.employeeCode,
            employeeName: r.employeeName,
            payday: r.payday !== undefined && r.payday !== '' ? Number(r.payday) : undefined,
            lop: r.lop !== undefined && r.lop !== '' ? Number(r.lop) : undefined,
            arrear: r.arrear !== undefined && r.arrear !== '' ? Number(r.arrear) : undefined,
            monthlyCtc: r.monthlyCtc !== undefined && r.monthlyCtc !== '' ? String(r.monthlyCtc) : undefined,
            monthlyRate: r.monthlyRate !== undefined && r.monthlyRate !== '' ? Number(r.monthlyRate) : undefined,
            remark: r.remark || "",
            hrSpoc: r.hrSpoc || "",
            dateOfJoining: r.dateOfJoining || "",
            dateOfResign: r.dateOfResign || "",
            dateOfLeaving: r.dateOfLeaving || "",
            bankHold: r.bankHold || "",
            resignRemarks: r.resignRemarks || "",
            savedBy: r.savedBy || "Admin",
            savedAt: new Date()
          });
        }
      }
      await doc.save();
    }

    res.json({ success: true, message: "Attendance records processed successfully", doc });
  } catch (err) {
    console.error("Save Attendance Error:", err);
    res.status(500).json({ error: err.message });
  }
});

// GET attendance records for a project+month+year
// CTC is fetched from OnboardingSubmission and added to each record
router.get("/", async (req, res) => {
  try {
    let month = req.query['month[]'] || req.query.month;

    const { projectId, year } = req.query;

    if (!projectId || !month || !year) {
      return res.status(400).json({ error: "Missing query parameters: projectId, month, year" });
    }

    // Map short month names to full ones to handle robust multi-select months query
    const shortToFullMonth = {
      'jan': 'January', 'feb': 'February', 'mar': 'March', 'apr': 'April', 'may': 'May', 'jun': 'June',
      'jul': 'July', 'aug': 'August', 'sep': 'September', 'oct': 'October', 'nov': 'November', 'dec': 'December'
    };

    const monthsInput = Array.isArray(month) ? month : [month];
    const months = monthsInput.map(m => {
      if (!m) return m;
      const lower = m.toLowerCase().trim();
      return shortToFullMonth[lower] || shortToFullMonth[lower.slice(0, 3)] || m;
    });

    const docs = await Attendance.find({
      projectId,
      month: { $in: months },
      year
    }).lean();

    // Flatten all records across months
    let records = [];
    docs.forEach(doc => {
      if (doc && doc.records) {
        doc.records.forEach(r => {
          records.push({ 
            ...r,
            month: doc.month,
            year: doc.year
          });
        });
      }
    });

    // For each record, fetch the CTC from OnboardingSubmission (set once during onboarding)
    if (records.length > 0) {
      records = await Promise.all(records.map(async (record) => {
        const employeeCode = normalizeString(record.employeeCode);
        const projectCode = normalizeString(projectId);

        let onboarding = null;
        if (employeeCode) {
          const employeeCodeRegex = new RegExp(`^${escapeRegExp(employeeCode)}$`, "i");
          const baseQuery = { employeeCode: employeeCodeRegex };

          if (projectCode) {
            const projectCodeRegex = new RegExp(`^${escapeRegExp(projectCode)}$`, "i");
            onboarding = await OnboardingSubmission.findOne({
              ...baseQuery,
              $or: [
                { projectCode: projectCodeRegex },
                { projectName: projectCodeRegex }
              ]
            }).lean();
          }

          if (!onboarding) {
            onboarding = await OnboardingSubmission.findOne(baseQuery).lean();
          }
        }

        let finalCtc = "";
        if (record.ctcApplicable) {
          finalCtc = record.ctcApplicable;
        } else {
          const latestOnboardingCtc = onboarding ? (onboarding.monthlyCTC || onboarding.ctc || "") : "";
          finalCtc = await getCtcForEmployee(employeeCode, record.month || month, record.year || year, latestOnboardingCtc);
        }

        const cleanedCtc = normalizeNumericCtc(finalCtc);
        record.monthlyCtc = cleanedCtc;
        record.monthlyCTC = cleanedCtc;

        // Populate revision details from the actual attendance record
        // if they were saved during salary-revision
        return record;
      }));
    }

    // Support both the legacy direct array response and the new { success: true, data: [...] } wrapper
    res.json(records);

  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST salary revision for multiple employees
router.post("/salary-revision", async (req, res) => {
  try {
    const { projectId, projectName, revisions } = req.body;

    if (!projectId || !revisions || !Array.isArray(revisions)) {
      return res.status(400).json({ error: "Missing required fields: projectId and revisions array are required" });
    }

    const savedBy = req.body.savedBy || "Admin";
    const savedAt = new Date();

    for (const rev of revisions) {
      const { employeeCode, employeeName, wef, oldCtc, newCtc, remarks } = rev;

      if (!employeeCode || !wef || !newCtc) {
        continue; // Skip invalid or incomplete revision entries
      }

      // Clean CTC strings
      const cleanedOldCtc = normalizeNumericCtc(oldCtc);
      const cleanedNewCtc = normalizeNumericCtc(newCtc);



      // 2. Generate months from effectiveFrom (wef) to current month
      const months = getMonthsBetween(wef, new Date());

      for (const { monthName, year } of months) {
        let doc = await Attendance.findOne({ projectId, month: monthName, year });
        if (!doc) {
          doc = new Attendance({
            projectId,
            projectName: projectName || "",
            month: monthName,
            year,
            records: []
          });
        }

        const existingRecordIndex = doc.records.findIndex(existing => existing.employeeCode === employeeCode);
        if (existingRecordIndex !== -1) {
          const existing = doc.records[existingRecordIndex];
          existing.oldCtc = cleanedOldCtc;
          existing.newCtc = cleanedNewCtc;
          existing.revisedFrom = wef;
          existing.ctcApplicable = cleanedNewCtc;
          existing.revisionRemarks = remarks || "";
          existing.savedBy = savedBy;
          existing.savedAt = savedAt;
        } else {
          doc.records.push({
            employeeCode,
            employeeName: employeeName || onboarding?.employeeName || "",
            oldCtc: cleanedOldCtc,
            newCtc: cleanedNewCtc,
            revisedFrom: wef,
            ctcApplicable: cleanedNewCtc,
            revisionRemarks: remarks || "",
            savedBy,
            savedAt
          });
        }

        await doc.save();
      }
    }

    res.json({ success: true, message: "Salary revisions saved and processed successfully" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/tab-data", async (req, res) => {
  try {
    const { projectId, projectName, sheetName, records, allEmployeeIds } = req.body;

    if (!projectId || !sheetName || !Array.isArray(records) || records.length === 0) {
      return res.status(400).json({ error: "projectId, sheetName and records are required" });
    }

    const month = sheetName;
    const year = new Date().getFullYear().toString();

    let doc = await Attendance.findOne({ projectId, month, year });

    if (!doc) {
      doc = new Attendance({
        projectId,
        projectName: projectName || "",
        month,
        year,
        records: []
      });
    }

    // Wipe records for deselected employees
    if (allEmployeeIds && Array.isArray(allEmployeeIds)) {
      const selectedCodes = records.map(r => r.employeeCode).filter(Boolean);
      const deselectedCodes = allEmployeeIds.filter(code => !selectedCodes.includes(code));
      
      doc.records = doc.records.filter(r => !deselectedCodes.includes(r.employeeCode));
    }

    for (const r of records) {
      if (!r.employeeCode) continue;

      const existingIdx = doc.records.findIndex(e => e.employeeCode === r.employeeCode);
      const mapped = mapTabFields(sheetName, r);

      if (existingIdx !== -1) {
        Object.assign(doc.records[existingIdx], mapped, {
          sheetName,
          savedBy: "Admin",
          savedAt: new Date()
        });
      } else {
        doc.records.push({
          employeeCode: r.employeeCode,
          employeeName: r.employeeName,
          sheetName,
          ...mapped,
          savedBy: "Admin",
          savedAt: new Date()
        });
      }
    }

    await doc.save();
    res.json({ success: true, saved: records.length });
  } catch (err) {
    console.error("tab-data save error:", err);
    res.status(500).json({ error: err.message });
  }
});

function mapTabFields(sheetName, r) {
  const get = (key) => r[key] !== undefined ? r[key] : '';

  if (sheetName === 'New Joiner Pay Master') {
    return {
      basic: get('col_3'), dateOfJoining: get('col_4'), daAllowance: get('col_5'),
      cca: get('col_6'), childHostel: get('col_7'), hra: get('col_8'),
      specialAllowance: get('col_9'), booksAndMagazineAllowance: get('col_10'),
      eduall: get('col_11'), uniformAllowance: get('col_12'),
      communicationAllowance: get('col_13'), drvall: get('col_14'),
      fulall: get('col_15'), sodexo: get('col_16'), gift: get('col_17'),
      ltarim: get('col_18'), employerEsi: get('col_19'), employerPf: get('col_20'),
      gratuity: get('col_21'), variablePay: get('col_22'), ctc: get('col_23'),
      avpay: get('col_24'), mvpay: get('col_25'),
    };
  }

  if (sheetName === 'HRD Master Change' || sheetName === 'New Joiner HRD Master') {
    return {
      dateOfJoining: get('col_3'), dol: get('col_4'), dateOfBirth: get('col_5'),
      gender: get('col_6'), region: get('col_7'), locName: get('col_8'),
      state: get('col_9'), payrollGroup: get('col_10'), vertical: get('col_11'),
      dsgName: get('col_12'), grdName: get('col_13'), businessUnit: get('col_14'),
      functionName: get('col_15'), costName: get('col_16'), panNo: get('col_17'),
      pfNo: get('col_18'), esiNo: get('col_19'), uanNo: get('col_20'),
      aadhaarNo: get('col_21'), maritalStatus: get('col_22'),
      fatherHusbandName: get('col_23'), bankName: get('col_24'),
      bankAccountNo: get('col_25'), ifscCode: get('col_26'), email: get('col_27'),
      mobileNo: get('col_28'), hrSpoc: get('col_29'),
    };
  }

  if (sheetName === 'One Time Payment') {
    return {
      bonus: get('col_3'), varpay: get('col_4'), awdall: get('col_5'),
      gift: get('col_6'), othern: get('col_7'), matben: get('col_8'),
      lvncas: get('col_9'), notpay: get('col_10'), gratuity: get('col_11'),
      refbon: get('col_12'), incent: get('col_13'), relall: get('col_14'),
      variablePay: get('col_15'), vpPrvYr: get('col_16'), vpCurYr: get('col_17'),
      projectAllowance: get('col_18'), vpf: get('col_19'), gpfded: get('col_20'),
      hbaded: get('col_21'), apgli: get('col_22'), cugded: get('col_23'),
      gsided: get('col_24'), othded: get('col_25'), lonSaladv: get('col_26'),
      lonOther: get('col_27'), insded: get('col_28'), lunded: get('col_29'),
      notded: get('col_30'), donate: get('col_31'),
    };
  }

  if (sheetName === 'Medical') {
    return {
      medicalSelf: get('col_3'), medicalParents: get('col_4'),
      medicalParentsSenior: get('col_5'), handicappedChild: get('col_6'),
      medicalRelatives: get('col_7'), hrSpoc: get('col_8'),
    };
  }

  return {};
}

module.exports = router;
