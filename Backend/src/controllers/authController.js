const User = require("../models/User");
const jwt = require("jsonwebtoken");
const { sendMail, sendMailAsUser } = require("../utils/mailer");
const otpStore = require("../utils/passwordResetOtp");

const ALLOWED_ROLES = [
  "HR",
  "Admin",
  "HR Admin",
  "HR User",
  "Vertical Admin",
  "Vertical Head",
  "Office Admin",
  "Office User",
  "IT Admin",
  "Employee",
  "System Admin",
  "Project Admin",
  "Accounts",
<<<<<<< HEAD
  "Vendor",
=======
  "BHR",
>>>>>>> 44928e6f2fd840b50695d2de5a07991efeb5c750
];

const SECRET_KEY = process.env.JWT_SECRET || "your-secret-key-change-in-production";

// Register new user (only by admin)
const registerUser = async (req, res) => {
  try {
    const { email, password, employeeName, employeeType, roles, adminId, phone, employeeCode, designation } = req.body;

    // Validate creator (Admin or HR Admin)
    const creator = await User.findById(adminId);
    if (!creator) {
      return res.status(403).json({ success: false, message: "Invalid admin ID" });
    }

    const isAppAdmin = creator.isSuperUser;
    const isHrAdmin = (creator.employeeType === "HR Admin");
    const isVerticalAdmin = (creator.employeeType === "Vertical Admin" || creator.employeeType === "Vertical Head");

    if (!isAppAdmin && !isHrAdmin && !isVerticalAdmin) {
      return res.status(403).json({
        success: false,
        message: "Only Admin, HR Admin, Vertical Admin or Vertical Head can create users"
      });
    }

    // Normalize and validate roles
    let userRoles = [];

    if (Array.isArray(roles) && roles.length > 0) {
      userRoles = roles
        .map(role => String(role).trim())
        .filter(role => ALLOWED_ROLES.includes(role));
    } else if (employeeType) {
      userRoles = [employeeType.trim()];
    }

    // Ensure at least one valid role
    if (!userRoles.length) {
      return res.status(400).json({
        success: false,
        message: "Invalid or missing roles provided",
      });
    }

    const primaryRole = userRoles[0];

    if (isHrAdmin && !isAppAdmin && primaryRole !== "HR") {
      return res.status(403).json({
        success: false,
        message: "HR Admin can only create HR users"
      });
    }

    // Check if user exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: "Email already exists"
      });
    }

    // Create new user with multiple roles
    const newUser = new User({
      email: email.trim().toLowerCase(),
      password,
      employeeName: employeeName.trim(),
      employeeType: primaryRole,
      roles: userRoles,
      phone,
      employeeCode,
      designation,
      createdBy: adminId,
      isSuperUser: userRoles.includes("Admin") || userRoles.includes("HR Admin") || userRoles.includes("System Admin"),
    });

    await newUser.save();

    // Send credential email to the new user
    try {
      const loginLink = "https://saral.nisg.org";

      const subject = "Welcome to NISG HR - Your Account Credentials";
      const text = `Hello ${employeeName},\n\nYour NISG HR account has been created.\n\nLogin ID: ${email}\nPassword: ${password}\n\nYou can login here: ${loginLink}\n\nBest regards,\nNISG HR Team`;
      const html = `
        <div style="font-family: Arial, sans-serif; line-height: 1.6;">
          <h2>Welcome to NISG HR</h2>
          <p>Hello <b>${employeeName}</b>,</p>
          <p>Your NISG HR account has been created by the administrator.</p>
          <p><b>Login ID:</b> ${email}<br>
             <b>Password:</b> ${password}</p>
          <p>You can login here: <a href="${loginLink}">${loginLink}</a></p>
          <hr>
          <p style="font-size: 12px; color: #666;">This is an automated message from the NISG HR System.</p>
        </div>
      `;

      try {
        await sendMailAsUser(adminId, {
          to: email,
          subject,
          text,
          html,
          senderName: "NISG HR"
        });
        console.log(`[registerUser] Credential email sent to ${email} successfully via admin OAuth.`);
      } catch (mailErr) {
        if (mailErr.code === "EMAIL_NOT_CONNECTED") {
          console.log(`[registerUser] Admin email not connected, falling back to system SMTP for ${email}`);
          await sendMail({
            to: email,
            subject,
            text,
            html
          });
          console.log(`[registerUser] Credential email sent to ${email} successfully via system SMTP.`);
        } else {
          throw mailErr;
        }
      }
    } catch (mailErr) {
      console.error(`[registerUser] Failed to send credential email to ${email}:`, mailErr.message);
      // We allow the registration to succeed even if the email fails (e.g., mailer not configured)
    }

    res.json({
      success: true,
      message: "User created successfully",
      user: {
        id: newUser._id,
        email: newUser.email,
        employeeName: newUser.employeeName,
        employeeType: newUser.employeeType,
        roles: newUser.roles
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Error creating user", error: err.message });
  }
};

// Login user
const loginUser = async (req, res) => {
  try {
    const { email: emailRaw, password } = req.body;
    const email = String(emailRaw || "").trim().toLowerCase();

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required"
      });
    }

    console.log(`[loginUser] Login attempt for: "${email}"`);
    const user = await User.findOne({ email });
    if (!user) {
      console.log(`[loginUser] User not found: "${email}"`);
      return res.status(401).json({
        success: false,
        message: "Invalid email or password"
      });
    }
    console.log(`[loginUser] User found, verifying password for: "${email}"`);

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password"
      });
    }

    if (!user.isActive) {
      return res.status(401).json({
        success: false,
        message: "User account is disabled"
      });
    }

    // Create JWT token
    const token = jwt.sign(
      {
        userId: user._id,
        email: user.email,
        employeeType: user.employeeType,
        isSuperUser: user.isSuperUser
      },
      SECRET_KEY,
      { expiresIn: "7d" }
    );

    res.json({
      success: true,
      message: "Login successful",
      token,
      user: {
        id: user._id,
        email: user.email,
        employeeName: user.employeeName,
        employeeType: user.employeeType,
        roles: user.roles && user.roles.length > 0 ? user.roles : [user.employeeType],
        isSuperUser: user.isSuperUser
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Error during login", error: err.message });
  }
};

// Get all users (admin only)
const getAllUsers = async (req, res) => {
  try {
    const { adminId } = req.body;

    const admin = await User.findById(adminId);
    if (!admin || !admin.isSuperUser) {
      return res.status(403).json({
        success: false,
        message: "Only admin can view users"
      });
    }

    const users = await User.find({}).select("-password");

    res.json({
      success: true,
      users
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Error fetching users", error: err.message });
  }
};

// Delete user (admin only)
const deleteUser = async (req, res) => {
  try {
    const { userId, adminId } = req.body;

    const admin = await User.findById(adminId);
    if (!admin || !admin.isSuperUser) {
      return res.status(403).json({
        success: false,
        message: "Only admin can delete users"
      });
    }

    await User.findByIdAndDelete(userId);

    res.json({
      success: true,
      message: "User deleted successfully"
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Error deleting user", error: err.message });
  }
};

// Update user name (authenticated user only)
const updateName = async (req, res) => {
  try {
    const token = req.headers.authorization?.split(" ")[1];
    if (!token) {
      return res.status(401).json({
        success: false,
        message: "No token provided"
      });
    }

    const decoded = jwt.verify(token, SECRET_KEY);
    const userId = decoded.userId;
    const { employeeName } = req.body;

    if (!employeeName || employeeName.trim() === "") {
      return res.status(400).json({
        success: false,
        message: "Employee name is required"
      });
    }

    const user = await User.findByIdAndUpdate(
      userId,
      { employeeName: employeeName.trim() },
      { new: true }
    );

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found"
      });
    }

    res.json({
      success: true,
      message: "Name updated successfully",
      user: {
        id: user._id,
        email: user.email,
        employeeName: user.employeeName
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({
      success: false,
      message: "Error updating name",
      error: err.message
    });
  }
};

// Change user password (authenticated user only)
const changePassword = async (req, res) => {
  try {
    const token = req.headers.authorization?.split(" ")[1];
    if (!token) {
      return res.status(401).json({
        success: false,
        message: "No token provided"
      });
    }

    const decoded = jwt.verify(token, SECRET_KEY);
    const userId = decoded.userId;
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        message: "Current password and new password are required"
      });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: "New password must be at least 6 characters long"
      });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found"
      });
    }

    // Verify current password
    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: "Current password is incorrect"
      });
    }

    // Update password
    user.password = newPassword;
    await user.save();

    res.json({
      success: true,
      message: "Password changed successfully"
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({
      success: false,
      message: "Error changing password",
      error: err.message
    });
  }
};

const requestForgotPasswordOtp = async (req, res) => {
  try {
    const { email: emailRaw } = req.body;
    const email = otpStore.normalizeEmail(emailRaw);
    if (!email) {
      return res.status(400).json({ success: false, message: "Email is required" });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "No account registered with this email.",
      });
    }

    if (!user.isActive) {
      return res.status(403).json({ success: false, message: "This account is disabled." });
    }

    const otp = String(Math.floor(100000 + Math.random() * 900000));
    const placed = otpStore.setOtp(email, otp);
    if (!placed.ok && placed.code === "COOLDOWN") {
      return res.status(429).json({
        success: false,
        message: `Please wait ${placed.waitSeconds} seconds before requesting another OTP.`,
      });
    }

    try {
      await sendMail({
        to: email,
        subject: "NISG HR — Password reset OTP",
        text: `Your OTP is ${otp}. It expires in 10 minutes. If you did not request this, ignore this email.`,
        html: `<p>Your OTP is <strong>${otp}</strong>.</p><p>It expires in 10 minutes.</p><p>If you did not request a password reset, you can ignore this email.</p>`,
      });
    } catch (mailErr) {
      if (mailErr.code === "SMTP_NOT_CONFIGURED") {
        console.error("Forgot password: SMTP not configured");
        return res.status(503).json({
          success: false,
          message: "Email is not configured on the server. Contact administrator.",
        });
      }
      console.error(mailErr);
      return res.status(500).json({ success: false, message: "Failed to send email." });
    }

    res.json({
      success: true,
      message: "OTP sent to your email.",
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Error sending OTP", error: err.message });
  }
};

const resetPasswordWithOtp = async (req, res) => {
  try {
    const email = otpStore.normalizeEmail(req.body.email);
    const otp = String(req.body.otp || "").trim();
    const newPassword = req.body.newPassword;

    if (!email || !otp || !newPassword) {
      return res.status(400).json({
        success: false,
        message: "Email, OTP, and new password are required",
      });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: "New password must be at least 6 characters long",
      });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(404).json({ success: false, message: "No account registered with this email." });
    }

    const check = otpStore.verifyAndConsume(email, otp);
    if (!check.ok) {
      if (check.reason === "TOO_MANY_ATTEMPTS") {
        return res.status(400).json({ success: false, message: "Too many attempts. Request a new OTP." });
      }
      return res.status(400).json({ success: false, message: "Invalid or expired OTP." });
    }

    user.password = newPassword;
    await user.save();

    res.json({ success: true, message: "Password updated. You can log in with your new password." });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Error resetting password", error: err.message });
  }
};

// Update user details (admin only)
const updateUser = async (req, res) => {
  try {
    const { userId, adminId, email, phone, password } = req.body;

    // Verify admin
    const admin = await User.findById(adminId);
    if (!admin || !admin.isSuperUser) {
      return res.status(403).json({
        success: false,
        message: "Only admin can update user details",
      });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    // Update fields
    if (email) user.email = email;
    if (phone) user.phone = phone;
    if (password && password.trim().length >= 6) {
      user.password = password;
    }

    // Handle roles update
    const { roles } = req.body;
    if (Array.isArray(roles) && roles.length > 0) {
      // Normalize and filter roles
      const userRoles = roles
        .map(role => String(role).trim())
        .filter(role => ALLOWED_ROLES.includes(role));

      if (userRoles.length > 0) {
        user.roles = userRoles;
        user.employeeType = userRoles[0]; // Set primary role
        
        // Update superuser status if any admin role is present
        user.isSuperUser = userRoles.includes("Admin") || 
                          userRoles.includes("HR Admin") || 
                          userRoles.includes("System Admin");
      }
    }

    await user.save();

    res.json({
      success: true,
      message: "User updated successfully",
      user: {
        id: user._id,
        email: user.email,
        employeeName: user.employeeName,
        phone: user.phone,
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Error updating user", error: err.message });
  }
};

// Get HR user emails for SPOC dropdown (any authenticated user)
const getHrUserEmails = async (req, res) => {
  try {
    const token = req.headers.authorization?.split(" ")[1];
    const nisgActor = req.headers["nisg-actor"];

    // Allow if valid token OR if it's an onboarding employee
    if (nisgActor !== "employee") {
      if (!token || token === "null" || token === "undefined") {
        return res.status(401).json({ success: false, message: "No token provided" });
      }
      jwt.verify(token, SECRET_KEY);
    }

    // Fetch all active HR-type users (checking both primary employeeType and roles array)
    const hrUsers = await User.find({
      isActive: true,
      $or: [
        { employeeType: { $in: ["HR", "HR Admin", "HR User"] } },
        { roles: { $in: ["HR", "HR Admin", "HR User"] } }
      ]
    }).select("email employeeName employeeType").lean();

    res.json({
      success: true,
      users: hrUsers.map(u => ({
        email: u.email,
        name: u.employeeName,
        role: u.employeeType
      }))
    });
  } catch (err) {
    console.error("getHrUserEmails error:", err);
    res.status(500).json({ success: false, message: "Failed to fetch HR users" });
  }
};

module.exports = {
  registerUser,
  loginUser,
  getAllUsers,
  deleteUser,
  updateName,
  changePassword,
  requestForgotPasswordOtp,
  resetPasswordWithOtp,
  updateUser,
  getHrUserEmails,
};
