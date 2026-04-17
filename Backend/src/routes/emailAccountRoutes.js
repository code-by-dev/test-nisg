/**
 * Email Account Routes — OAuth 2.0 flow for connecting Gmail / Outlook
 *
 * Routes:
 *   GET  /oauth/microsoft/start     → redirect to Microsoft consent
 *   GET  /oauth/microsoft/start     → redirect to Microsoft consent
 *   GET  /oauth/microsoft/callback  → handle Microsoft callback
 *   GET  /status                    → check connection status (requires JWT)
 *   DELETE /disconnect              → remove connected email (requires JWT)
 */

const express = require("express");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { encrypt } = require("../utils/tokenEncryption");
const {
  getMicrosoftAuthUrl,
  getMicrosoftTokens,
  refreshMicrosoftToken,
} = require("../utils/oauthService");

const router = express.Router();
const SECRET_KEY = process.env.JWT_SECRET || "your-secret-key-change-in-production";

// ─── Helpers ───────────────────────────────────────────────────────────────────

function extractUserId(req) {
  const auth = req.headers.authorization || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : null;
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, SECRET_KEY);
    return decoded.userId;
  } catch (_) {
    return null;
  }
}

function buildSuccessHtml(email) {
  return `
    <!DOCTYPE html>
    <html>
    <head><title>Email Connected</title></head>
    <body style="font-family:Arial,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;background:#f0fdf4;">
      <div style="text-align:center;padding:40px;background:white;border-radius:12px;box-shadow:0 4px 20px rgba(0,0,0,0.1);">
        <div style="font-size:48px;margin-bottom:16px;">✅</div>
        <h2 style="color:#16a34a;margin:0 0 8px;">Email Connected Successfully!</h2>
        <p style="color:#666;margin:0 0 20px;">Connected as <strong>${email}</strong></p>
        <p style="color:#999;font-size:13px;">This window will close automatically...</p>
      </div>
      <script>
        if (window.opener) {
          window.opener.postMessage({ type: "OAUTH_EMAIL_CONNECTED", email: "${email}" }, "*");
          setTimeout(() => window.close(), 2000);
        }
      </script>
    </body>
    </html>
  `;
}

function buildErrorHtml(message) {
  return `
    <!DOCTYPE html>
    <html>
    <head><title>Connection Failed</title></head>
    <body style="font-family:Arial,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;background:#fef2f2;">
      <div style="text-align:center;padding:40px;background:white;border-radius:12px;box-shadow:0 4px 20px rgba(0,0,0,0.1);">
        <div style="font-size:48px;margin-bottom:16px;">❌</div>
        <h2 style="color:#dc2626;margin:0 0 8px;">Connection Failed</h2>
        <p style="color:#666;margin:0 0 20px;">${message}</p>
        <button onclick="window.close()" style="padding:10px 24px;background:#dc2626;color:white;border:none;border-radius:6px;cursor:pointer;font-size:14px;">Close</button>
      </div>
      <script>
        if (window.opener) {
          window.opener.postMessage({ type: "OAUTH_EMAIL_ERROR", error: "${message}" }, "*");
        }
      </script>
    </body>
    </html>
  `;
}

// ─── Microsoft OAuth ───────────────────────────────────────────────────────────

router.get("/oauth/microsoft/start", (req, res) => {
  try {
    const userId = extractUserId(req);
    if (!userId) {
      const tokenParam = req.query.token;
      if (!tokenParam) {
        return res.status(401).json({ success: false, message: "Authorization required" });
      }
      try {
        jwt.verify(tokenParam, SECRET_KEY);
      } catch (_) {
        return res.status(401).json({ success: false, message: "Invalid token" });
      }
    }

    const state = req.query.token || (req.headers.authorization || "").slice(7);
    const url = getMicrosoftAuthUrl(state);
    res.redirect(url);
  } catch (err) {
    console.error("[OAuth Microsoft Start]", err);
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get("/oauth/microsoft/callback", async (req, res) => {
  try {
    const { code, state, error, error_description } = req.query;

    if (error) {
      return res.send(buildErrorHtml(`Microsoft authorization denied: ${error_description || error}`));
    }

    if (!code || !state) {
      return res.send(buildErrorHtml("Missing authorization code or state"));
    }

    let userId;
    try {
      const decoded = jwt.verify(state, SECRET_KEY);
      userId = decoded.userId;
    } catch (_) {
      return res.send(buildErrorHtml("Invalid or expired session. Please try again."));
    }

    const tokens = await getMicrosoftTokens(code);

    const user = await User.findById(userId);
    if (!user) {
      return res.send(buildErrorHtml("User not found"));
    }

    user.emailAccount = {
      provider: "outlook",
      emailAddress: tokens.email,
      accessToken: encrypt(tokens.accessToken),
      refreshToken: encrypt(tokens.refreshToken),
      tokenExpiry: tokens.expiryDate,
      connectedAt: new Date(),
    };
    await user.save();

    console.log(`[OAuth] Microsoft email connected for user ${userId}: ${tokens.email}`);
    res.send(buildSuccessHtml(tokens.email));
  } catch (err) {
    console.error("[OAuth Microsoft Callback]", err);
    res.send(buildErrorHtml("Failed to connect Microsoft account. Please try again."));
  }
});

// ─── Status & Disconnect ──────────────────────────────────────────────────────

router.get("/status", async (req, res) => {
  try {
    const userId = extractUserId(req);
    if (!userId) {
      return res.status(401).json({ success: false, message: "Authorization required" });
    }

    const user = await User.findById(userId).select("emailAccount").lean();
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    const ea = user.emailAccount;
    const connected = Boolean(ea && ea.provider && ea.refreshToken);

    res.json({
      success: true,
      connected,
      provider: connected ? ea.provider : null,
      emailAddress: connected ? ea.emailAddress : null,
      connectedAt: connected ? ea.connectedAt : null,
    });
  } catch (err) {
    console.error("[EmailAccount Status]", err);
    res.status(500).json({ success: false, message: "Error checking email status" });
  }
});

router.delete("/disconnect", async (req, res) => {
  try {
    const userId = extractUserId(req);
    if (!userId) {
      return res.status(401).json({ success: false, message: "Authorization required" });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    user.emailAccount = {
      provider: null,
      emailAddress: "",
      accessToken: "",
      refreshToken: "",
      tokenExpiry: null,
      connectedAt: null,
    };
    await user.save();

    console.log(`[OAuth] Email disconnected for user ${userId}`);
    res.json({ success: true, message: "Email account disconnected" });
  } catch (err) {
    console.error("[EmailAccount Disconnect]", err);
    res.status(500).json({ success: false, message: "Error disconnecting email" });
  }
});

module.exports = router;
