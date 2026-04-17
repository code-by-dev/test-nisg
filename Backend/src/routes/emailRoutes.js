const express = require("express");
const router = express.Router();
const jwt = require("jsonwebtoken");
const { sendMailAsUser } = require("../utils/mailer");

const SECRET_KEY = process.env.JWT_SECRET || "your-secret-key-change-in-production";

router.post("/send-email", async (req, res) => {
  try {
    const { to, subject, body, fromEmail, hrName } = req.body;

    if (!to || !subject || !body) {
      return res.status(400).json({ success: false, message: "Missing to, subject, or body" });
    }

    // Extract userId from JWT
    const auth = req.headers.authorization || "";
    const token = auth.startsWith("Bearer ") ? auth.slice(7) : null;
    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Authorization required. Please log in.",
      });
    }

    let userId;
    try {
      const decoded = jwt.verify(token, SECRET_KEY);
      userId = decoded.userId;
    } catch (_) {
      return res.status(401).json({ success: false, message: "Invalid or expired token" });
    }

    // Treat 'body' as plain text + generate HTML
    const htmlBody = body.replace(/\n/g, "<br>");

    await sendMailAsUser(userId, {
      to,
      subject,
      text: body,
      html: htmlBody,
      senderName: hrName || "",
      replyTo: fromEmail,
    });

    res.json({ success: true, message: "Email sent successfully" });
  } catch (err) {
    console.error("Email send error:", err);

    if (err.code === "EMAIL_NOT_CONNECTED") {
      return res.status(403).json({
        success: false,
        message: "Your email is not connected. Please connect your Gmail or Outlook account from your profile to send emails.",
        code: "EMAIL_NOT_CONNECTED",
      });
    }

    if (err.code === "USER_NOT_FOUND") {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    res.status(500).json({
      success: false,
      message: "Failed to send email",
      error: err.message,
    });
  }
});

module.exports = router;
