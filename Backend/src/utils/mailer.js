/**
 * Mailer Utility — supports both system SMTP and per-user OAuth sending.
 *
 * - sendMail()        → uses fixed SMTP credentials from .env (for system emails)
 * - sendMailAsUser()  → uses the logged-in user's OAuth tokens (Gmail XOAUTH2 / Outlook Graph API)
 */

const nodemailer = require("nodemailer");
const User = require("../models/User");
const { encrypt, decrypt } = require("./tokenEncryption");
const {
  refreshMicrosoftToken,
} = require("./oauthService");

// ─── System SMTP (unchanged from original) ────────────────────────────────────

let _transporter = null;

function getSmtpConfigured() {
  return Boolean(
    process.env.SMTP_HOST &&
      process.env.SMTP_PORT &&
      process.env.SMTP_USER &&
      process.env.SMTP_PASS
  );
}

function getTransporter() {
  if (_transporter) return _transporter;
  if (!getSmtpConfigured()) return null;

  const port = Number(process.env.SMTP_PORT);
  const secure =
    String(process.env.SMTP_SECURE || "").toLowerCase() === "true" ||
    port === 465;

  _transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });

  return _transporter;
}

/**
 * Send email using the system SMTP account.
 * Used for password reset OTPs and other system-level emails.
 */
async function sendMail({ to, cc, subject, text, html, replyTo, from }) {
  const transporter = getTransporter();
  if (!transporter) {
    const err = new Error("SMTP_NOT_CONFIGURED");
    err.code = "SMTP_NOT_CONFIGURED";
    throw err;
  }

  const mailOptions = {
    from: from || process.env.SMTP_FROM || process.env.SMTP_USER,
    to,
    cc,
    subject,
    text,
    html,
    replyTo,
  };

  return transporter.sendMail(mailOptions);
}

// ─── Per-User OAuth Email Sending ──────────────────────────────────────────────

/**
 * Ensure the user's access token is fresh. If expired, refresh it and persist.
 * @param {Object} user – Mongoose User document
 * @returns {{ accessToken: string, provider: string, emailAddress: string }}
 */
async function _ensureFreshToken(user) {
  const ea = user.emailAccount;
  if (!ea || !ea.provider || !ea.refreshToken) {
    const err = new Error("EMAIL_NOT_CONNECTED");
    err.code = "EMAIL_NOT_CONNECTED";
    throw err;
  }

  const decryptedRefresh = decrypt(ea.refreshToken);
  let decryptedAccess = ea.accessToken ? decrypt(ea.accessToken) : "";
  let tokenExpiry = ea.tokenExpiry;

  // Refresh if token is expired or will expire within 2 minutes
  const needsRefresh =
    !decryptedAccess ||
    !tokenExpiry ||
    new Date(tokenExpiry).getTime() < Date.now() + 2 * 60 * 1000;

  if (needsRefresh) {
    console.log(`[Mailer] Refreshing ${ea.provider} token for ${ea.emailAddress}`);
    let refreshed;

    if (ea.provider === "outlook") {
      refreshed = await refreshMicrosoftToken(decryptedRefresh);
    } else {
      throw new Error(`Unknown email provider: ${ea.provider}`);
    }

    decryptedAccess = refreshed.accessToken;
    tokenExpiry = refreshed.expiryDate;

    // Persist new access token
    user.emailAccount.accessToken = encrypt(decryptedAccess);
    user.emailAccount.tokenExpiry = tokenExpiry;
    await user.save();
  }

  return {
    accessToken: decryptedAccess,
    provider: ea.provider,
    emailAddress: ea.emailAddress,
  };
}



/**
 * Send email via Microsoft Graph API.
 */
async function _sendViaOutlook(accessToken, emailAddress, mailOptions) {
  // Build the Graph API message object
  const toRecipients = String(mailOptions.to)
    .split(",")
    .map((e) => e.trim())
    .filter(Boolean)
    .map((email) => ({
      emailAddress: { address: email },
    }));

  const message = {
    subject: mailOptions.subject,
    body: {
      contentType: mailOptions.html ? "HTML" : "Text",
      content: mailOptions.html || mailOptions.text || "",
    },
    toRecipients,
  };

  if (mailOptions.cc) {
    const ccRecipients = String(mailOptions.cc)
      .split(",")
      .map((e) => e.trim())
      .filter(Boolean)
      .map((email) => ({
        emailAddress: { address: email },
      }));
    if (ccRecipients.length > 0) {
      message.ccRecipients = ccRecipients;
    }
  }

  if (mailOptions.replyTo) {
    message.replyTo = [
      { emailAddress: { address: mailOptions.replyTo } },
    ];
  }

  const resp = await fetch("https://graph.microsoft.com/v1.0/me/sendMail", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ message, saveToSentItems: true }),
  });

  if (!resp.ok) {
    const errBody = await resp.text();
    throw new Error(`Outlook send failed (${resp.status}): ${errBody}`);
  }

  return { messageId: null, response: "Sent via Microsoft Graph" };
}

/**
 * Send email using the logged-in user's connected email account.
 * @param {string} userId – MongoDB user ID
 * @param {Object} mailOptions – { to, subject, text, html, replyTo, senderName }
 */
async function sendMailAsUser(userId, mailOptions) {
  const user = await User.findById(userId);
  if (!user) {
    const err = new Error("USER_NOT_FOUND");
    err.code = "USER_NOT_FOUND";
    throw err;
  }

  const { accessToken, provider, emailAddress } = await _ensureFreshToken(user);

  console.log(`[Mailer] Sending email as ${emailAddress} (${provider}) to ${mailOptions.to}`);

  if (provider === "outlook") {
    return _sendViaOutlook(accessToken, emailAddress, mailOptions);
  } else {
    throw new Error(`Unsupported email provider: ${provider}`);
  }
}

module.exports = { sendMail, sendMailAsUser };
