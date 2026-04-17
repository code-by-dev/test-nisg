const path = require("path");
const fs = require("fs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");

const SECRET_KEY = process.env.JWT_SECRET || "your-secret-key-change-in-production";

function getUserIdFromReq(req) {
  const token = req.headers.authorization?.split(" ")[1];
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, SECRET_KEY);
    return decoded.userId;
  } catch {
    return null;
  }
}

function publicUploadUrl(req, relativePath) {
  const base =
    process.env.PUBLIC_API_BASE ||
    `${req.protocol}://${req.get("host")}`;
  return `${base.replace(/\/$/, "")}${relativePath.startsWith("/") ? "" : "/"}${relativePath}`;
}

const getProfile = async (req, res) => {
  try {
    const userId = getUserIdFromReq(req);
    if (!userId) {
      return res.status(401).json({ success: false, message: "No token provided" });
    }
    const user = await User.findById(userId).select("-password");
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }
    let profilePic = user.profilePic || "";
    if (profilePic && !/^https?:\/\//i.test(profilePic) && profilePic.startsWith("/")) {
      profilePic = publicUploadUrl(req, profilePic);
    }
    res.json({
      success: true,
      name: user.employeeName,
      email: user.email,
      profilePic: profilePic || undefined,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Error loading profile", error: err.message });
  }
};

const updateProfileName = async (req, res) => {
  try {
    const userId = getUserIdFromReq(req);
    if (!userId) {
      return res.status(401).json({ success: false, message: "No token provided" });
    }
    const raw = req.body.name ?? req.body.employeeName;
    const employeeName = typeof raw === "string" ? raw.trim() : "";
    if (!employeeName) {
      return res.status(400).json({ success: false, message: "Name is required" });
    }
    const user = await User.findByIdAndUpdate(
      userId,
      { employeeName },
      { returnDocument: "after", runValidators: true }
    ).select("-password");

    if (!user) {
      console.warn(`[updateProfileName] User not found: ${userId}`);
      return res.status(404).json({ success: false, message: "User not found" });
    }

    console.log(`[updateProfileName] Success for ${user.email}: "${user.employeeName}"`);

    res.json({
      success: true,
      message: "Profile name updated successfully",
      name: user.employeeName,
      user: {
        id: user._id,
        email: user.email,
        employeeName: user.employeeName
      }
    });
  } catch (err) {
    console.error("[updateProfileName] Error:", err.message);
    res.status(500).json({ success: false, message: "Error updating profile name", error: err.message });
  }
};

const updateProfilePassword = async (req, res) => {
  try {
    const userId = getUserIdFromReq(req);
    if (!userId) {
      return res.status(401).json({ success: false, message: "No token provided" });
    }
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ success: false, message: "Current password and new password are required" });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ success: false, message: "New password must be at least 6 characters long" });
    }
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }
    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: "Current password is incorrect" });
    }
    user.password = newPassword;
    await user.save();
    res.json({ success: true, message: "Password changed successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Error changing password", error: err.message });
  }
};

const uploadProfilePicture = async (req, res) => {
  try {
    const userId = getUserIdFromReq(req);
    if (!userId) {
      if (req.file?.path) fs.unlink(req.file.path, () => {});
      return res.status(401).json({ success: false, message: "No token provided" });
    }
    if (!req.file) {
      return res.status(400).json({ success: false, message: "No image file uploaded" });
    }
    const relative = `/uploads/profile/${req.file.filename}`;
    const user = await User.findById(userId);
    if (!user) {
      fs.unlink(req.file.path, () => {});
      return res.status(404).json({ success: false, message: "User not found" });
    }
    if (user.profilePic && user.profilePic.startsWith("/uploads/profile/")) {
      const oldName = path.basename(user.profilePic);
      const oldPath = path.join(__dirname, "..", "..", "uploads", "profile", oldName);
      fs.unlink(oldPath, () => {});
    }
    user.profilePic = relative;
    await user.save();
    res.json({
      success: true,
      profilePic: publicUploadUrl(req, relative),
      message: "Profile picture updated",
    });
  } catch (err) {
    console.error(err);
    if (req.file?.path) fs.unlink(req.file.path, () => {});
    res.status(500).json({ success: false, message: "Error uploading picture", error: err.message });
  }
};

module.exports = {
  getProfile,
  updateProfileName,
  updateProfilePassword,
  uploadProfilePicture,
};
