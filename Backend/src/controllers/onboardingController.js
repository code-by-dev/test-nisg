const OnboardingSubmission = require("../models/OnboardingSubmission");
const { normalizeMultipartBody } = require("../utils/parseNestedFields");
const jwt = require("jsonwebtoken");
const { sendMail, sendMailAsUser } = require("../utils/mailer");
const mongoose = require("mongoose");

const SECRET_KEY = process.env.JWT_SECRET || "your-secret-key-change-in-production";

function normalizeMobile(v) {
  return String(v || "").replace(/[^\d]/g, "");
}

function getBearerToken(req) {
  const auth = req.headers.authorization || "";
  return auth.startsWith("Bearer ") ? auth.slice("Bearer ".length) : null;
}

async function submitOnboarding(req, res) {
  // req.body comes from either JSON or multipart (multer)
  const normalized = normalizeMultipartBody(req.body);

  const emailStr = String(normalized.email || "")
    .trim()
    .toLowerCase();
  const loginStr = String(normalized.loginId || "")
    .trim()
    .toLowerCase();

  if (loginStr) {
    normalized.loginId = loginStr;
  } else if (emailStr) {
    normalized.loginId = emailStr;
  }

  if (normalized.loginId && String(normalized.loginId).includes("@")) {
    normalized.email = emailStr || normalized.loginId;
  } else if (emailStr) {
    normalized.email = emailStr;
  }

  // insuranceMembers/nominees may come as objects with numeric keys; convert to arrays
  let insuranceMembers = normalized.insuranceMembers;
  if (insuranceMembers && !Array.isArray(insuranceMembers) && typeof insuranceMembers === "object") {
    insuranceMembers = Object.keys(insuranceMembers)
      .sort((a, b) => Number(a) - Number(b))
      .map((k) => insuranceMembers[k]);
  }

  let nominees = normalized.nominees;
  if (nominees && !Array.isArray(nominees) && typeof nominees === "object") {
    nominees = Object.keys(nominees)
      .sort((a, b) => Number(a) - Number(b))
      .map((k) => nominees[k]);
  }

  const submissionIdRaw = normalized.submissionId || normalized.existingSubmissionId || normalized.mongoId;
  delete normalized.submissionId;
  delete normalized.existingSubmissionId;
  delete normalized.mongoId;

  const nextStatus = normalized.status === "draft" ? "draft" : "submitted";

  const buildUpdatePayload = () => {
    const payload = {
      ...normalized,
      insuranceMembers: Array.isArray(insuranceMembers) ? insuranceMembers : [],
      nominees: Array.isArray(nominees) ? nominees : [],
      status: nextStatus,
    };
    if (!payload.password || String(payload.password).trim() === "") {
      delete payload.password;
    }
    return payload;
  };

  try {
    let doc = null;

    if (submissionIdRaw && mongoose.Types.ObjectId.isValid(String(submissionIdRaw))) {
      const existingDoc = await OnboardingSubmission.findById(submissionIdRaw);
      if (!existingDoc) {
        return res.status(404).json({ success: false, message: "Onboarding record not found" });
      }
      const payload = buildUpdatePayload();
      Object.assign(existingDoc, payload);
      await existingDoc.save();
      doc = existingDoc;
      console.log(
        `[submitOnboarding] Updated ${doc._id} for: "${doc.employeeName}" (${doc.email}), status: "${doc.status}"`
      );
    } else if (nextStatus === "submitted") {
      const or = [];
      const lid = String(normalized.loginId || "").trim().toLowerCase();
      const em = String(normalized.email || "").trim().toLowerCase();
      if (lid) or.push({ loginId: lid });
      if (em) or.push({ email: em });
      let prev = null;
      if (or.length) {
        prev = await OnboardingSubmission.findOne({ $or: or }).sort({ createdAt: -1 }).exec();
      }
      if (prev) {
        const payload = buildUpdatePayload();
        Object.assign(prev, payload);
        await prev.save();
        doc = prev;
        console.log(
          `[submitOnboarding] Employee updated existing ${doc._id} for: "${doc.employeeName}", status: "${doc.status}"`
        );
      }
    }

    if (!doc) {
      const payload = buildUpdatePayload();
      doc = await OnboardingSubmission.create(payload);
      console.log(
        `[submitOnboarding] Created record for: "${doc.employeeName}" (${doc.email}), loginId: "${doc.loginId}", status: "${doc.status}"`
      );
    }

    res.json({ success: true, id: doc._id, data: doc });
  } catch (err) {
    console.error(`[submitOnboarding] Error: ${err.message}`, err);
    res.status(500).json({ success: false, message: "Failed to submit onboarding", error: err.message });
  }
}

async function listOnboarding(req, res) {
  const { email, projectCode, employeeName, status, project } = req.query;

  const q = {};
  if (email) q.email = String(email).toLowerCase();
  if (projectCode) q.projectCode = String(projectCode);
  if (project) {
    // Search by both name or code for flexibility
    q.$or = [
      { projectName: new RegExp(String(project), "i") },
      { projectCode: new RegExp(String(project), "i") }
    ];
  }
  if (employeeName) q.employeeName = new RegExp(String(employeeName), "i");
  if (status) q.status = String(status);

  const items = await OnboardingSubmission.find(q).sort({ createdAt: -1 }).limit(200).lean();

  let includePassword = false;
  const token = getBearerToken(req);
  if (token) {
    try {
      jwt.verify(token, SECRET_KEY);
      includePassword = true;
    } catch (_) {
      /* public list: no passwords */
    }
  }

  const itemsOut = items.map((row) => {
    const o = { ...row };
    if (!includePassword) delete o.password;
    return o;
  });
  res.json({ success: true, items: itemsOut });
}

async function getOnboardingById(req, res) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid onboarding ID format" });
    }
    const item = await OnboardingSubmission.findById(id);
    if (!item) {
      return res.status(404).json({ success: false, message: "Onboarding form not found" });
    }
    const safe = item.toObject();
    const token = getBearerToken(req);
    let includePassword = false;
    if (token) {
      try {
        jwt.verify(token, SECRET_KEY);
        includePassword = true;
      } catch (_) {
        /* no password for anonymous */
      }
    }
    if (!includePassword) delete safe.password;
    res.json({ success: true, onboarding: safe });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildCaseInsensitiveExactMatch(value) {
  const trimmed = String(value || "").trim();
  if (!trimmed) return null;
  return new RegExp(`^${escapeRegExp(trimmed)}$`, "i");
}

async function getEmployeeNames(req, res) {
  try {
    const { projectName, employeeDesignation } = req.query;
    const q = {};
    const projectNameRegex = buildCaseInsensitiveExactMatch(projectName);
    const designationRegex = buildCaseInsensitiveExactMatch(employeeDesignation);
    if (projectNameRegex) q.projectName = projectNameRegex;
    if (designationRegex) q.employeeDesignation = designationRegex;
    const items = await OnboardingSubmission.find(q).select('employeeName').distinct('employeeName');
    res.json({ success: true, employeeNames: items });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Error fetching employee names", error: err.message });
  }
}

async function employeeLogin(req, res) {
  try {
    const { loginId, password } = req.body || {};

    if (!loginId || !password) {
      return res.status(400).json({
        success: false,
        message: "loginId and password are required",
      });
    }

    const normalizedLoginId = String(loginId).trim().toLowerCase();
    const normalizedPassword = String(password).trim();

    console.log(`[employeeLogin] Attempting for loginId: "${normalizedLoginId}"`);

    const digitsOnly = normalizedLoginId.replace(/\D/g, "");
    const orConditions = [
      { loginId: normalizedLoginId },
      { email: normalizedLoginId },
    ];
    // Older drafts sometimes used mobile as login; match normalized digits
    if (digitsOnly.length >= 10) {
      orConditions.push({ mobileNumber: digitsOnly });
      orConditions.push({ mobileNumber: normalizedLoginId });
    }

    // Try to find if the user exists at all (by loginId, email, or mobile)
    const user = await OnboardingSubmission.findOne({
      $or: orConditions,
    })
      .sort({ createdAt: -1 })
      .exec();

    if (!user) {
      console.log(`[employeeLogin] No record found for loginId/email: "${normalizedLoginId}"`);
      return res.status(401).json({
        success: false,
        message: "Invalid login credentials",
      });
    }

    // Now check password
    if (user.password !== normalizedPassword) {
      console.log(`[employeeLogin] Password mismatch for "${normalizedLoginId}". Provided: "${normalizedPassword}", Expected: "${user.password}"`);
      return res.status(401).json({
        success: false,
        message: "Invalid login credentials",
      });
    }

    console.log(`[employeeLogin] Successful login for: "${user.employeeName}" (${user.email})`);
    const onboarding = user.toObject();
    delete onboarding.password; // do not expose password back to browser

    res.json({ success: true, onboarding });
  } catch (err) {
    console.error(`[employeeLogin] Error: ${err.message}`, err);
    res.status(500).json({ success: false, message: "Employee login failed", error: err.message });
  }
}

async function sendCredentialsEmail(req, res) {
  try {
    const token = getBearerToken(req);
    if (!token) {
      return res.status(401).json({ success: false, message: "Authorization token is required" });
    }

    const decoded = jwt.verify(token, SECRET_KEY);
    const hrEmail = decoded.email;
    const hrUserId = decoded.userId;

    const { loginId, password, employeeEmail, employeeName } = req.body || {};
    if (!loginId || !password) {
      return res.status(400).json({ success: false, message: "loginId and password are required" });
    }

    const normalizedLoginId = String(loginId).trim().toLowerCase();
    const normalizedPassword = String(password).trim();

    console.log(`[sendCredentialsEmail] Attempting to send for loginId: "${normalizedLoginId}" to employeeEmail: "${employeeEmail}"`);

    // Use latest record when DB is connected. If DB is down, we still allow
    // sending email using payload fields from frontend.
    let item = null;
    if (mongoose.connection.readyState === 1) {
      item = await OnboardingSubmission.findOne({
        loginId: normalizedLoginId,
        password: normalizedPassword,
      })
        .sort({ createdAt: -1 })
        .exec();
      // If HR email used stale local data, fall back to email + password
      if (!item && String(employeeEmail || "").trim()) {
        item = await OnboardingSubmission.findOne({
          email: String(employeeEmail).trim().toLowerCase(),
          password: normalizedPassword,
        })
          .sort({ createdAt: -1 })
          .exec();
      }
    }

    const resolvedEmployeeEmail = item?.email || String(employeeEmail || "").trim().toLowerCase();
    const resolvedEmployeeName = item?.employeeName || String(employeeName || "").trim() || "Employee";

    if (!resolvedEmployeeEmail) {
      return res.status(400).json({ success: false, message: "Employee email is missing in onboarding record" });
    }

    const frontendUrl = process.env.FRONTEND_URL || "http://localhost:3000";
    const employeeLoginLink = `${frontendUrl}/employee-login.html?loginId=${encodeURIComponent(
      normalizedLoginId
    )}&password=${encodeURIComponent(normalizedPassword)}`;
    const employeeLoginBase = `${frontendUrl}/employee-login.html`;

    const subject = "NISG HR - Your Onboarding Login Details";

    const text = [
      `Hello ${resolvedEmployeeName},`,
      "",
      "Your NISG HR onboarding access is ready.",
      "Please use your email address as your Login ID.",
      "",
      `Login ID: ${normalizedLoginId}`,
      `Password: ${normalizedPassword}`,
      "",
      `Auto Login Link: ${employeeLoginLink}`,
      `Manual Login Page: ${employeeLoginBase}`,
      "",
      `Sent by HR: ${hrEmail}`,
    ].join("\n");

    const html = `
      <div style="font-family: Arial, sans-serif; line-height:1.5;">
        <p>Hello <b>${resolvedEmployeeName}</b>,</p>
        <p>Your NISG HR onboarding access is ready.</p>
        <p><b>Login ID:</b> ${normalizedLoginId}<br/>
           <b>Password:</b> ${normalizedPassword}</p>
        <p><b>Auto Login Link:</b> <a href="${employeeLoginLink}">${employeeLoginLink}</a></p>
        <p><b>Manual Login Page:</b> <a href="${employeeLoginBase}">${employeeLoginBase}</a></p>
        <hr/>
        <p style="font-size: 12px; color: #666;">Sent by HR: ${hrEmail}</p>
      </div>
    `;

    // Send using the HR user's connected OAuth email account
    await sendMailAsUser(hrUserId, {
      to: resolvedEmployeeEmail,
      subject,
      text,
      html,
      replyTo: hrEmail,
      senderName: "NISG HR",
    });

    if (item) {
      item.emailSentAt = new Date();
      item.emailSentBy = hrUserId || null;
      await item.save();
    }

    res.json({
      success: true,
      employeeLoginLink,
    });
  } catch (err) {
    console.error(err);
    if (err && err.code === "EMAIL_NOT_CONNECTED") {
      return res.status(403).json({
        success: false,
        message: "Your email is not connected. Please connect your Gmail or Outlook account from your profile to send emails.",
        code: "EMAIL_NOT_CONNECTED",
      });
    }
    if (err && err.code === "SMTP_NOT_CONFIGURED") {
      return res.status(501).json({
        success: false,
        message: "SMTP is not configured on server. Please configure SMTP env vars to send email.",
      });
    }
    res.status(500).json({ success: false, message: "Failed to send email", error: err.message });
  }
}

async function debugList(req, res) {
  try {
    const items = await OnboardingSubmission.find({}, { email: 1, loginId: 1, password: 1, employeeName: 1, status: 1, createdAt: 1 })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    console.log(`[debugList] Found ${items.length} items`);
    res.json({ success: true, count: items.length, items });
  } catch (err) {
    console.error(`[debugList] Error: ${err.message}`, err);
    res.status(500).json({ success: false, error: err.message });
  }
}

module.exports = {
  submitOnboarding,
  listOnboarding,
  getOnboardingById,
  getEmployeeNames,
  employeeLogin,
  sendCredentialsEmail,
  debugList,
};

