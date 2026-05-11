const User = require("../models/User");

/**
 * Check if user has required role
 */
const authorizeRole = (...allowedRoles) => {
  return async (req, res, next) => {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          message: "Not authenticated"
        });
      }

      // Get user details with latest role
      const user = await User.findById(req.user._id).select(
        "employeeType roles isSuperUser"
      );

      if (!user) {
        return res.status(401).json({
          success: false,
          message: "User not found"
        });
      }

      // Super user has all permissions
      if (user.isSuperUser) {
        req.userRole = user.employeeType;
        return next();
      }

      // Check current employee type
      const currentRole = user.employeeType;

      // Check if user has required role
      const hasRole =
        allowedRoles.includes(currentRole) ||
        (user.roles && user.roles.some(role => allowedRoles.includes(role)));

      if (!hasRole) {
        return res.status(403).json({
          success: false,
          message: `Access denied. Required roles: ${allowedRoles.join(", ")}`
        });
      }

      req.userRole = currentRole;
      next();
    } catch (error) {
      console.error("Authorization error:", error);
      res.status(500).json({
        success: false,
        message: "Authorization check failed",
        error: error.message
      });
    }
  };
};

/**
 * Check if user is HR or Admin
 */
const authorizeHRAdmin = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Not authenticated"
      });
    }

    const user = await User.findById(req.user._id).select(
      "employeeType isSuperUser"
    );

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "User not found"
      });
    }

    const isHRAdmin =
      user.isSuperUser ||
      user.employeeType === "HR Admin" ||
      user.employeeType === "Admin" ||
      user.employeeType === "System Admin";

    if (!isHRAdmin) {
      return res.status(403).json({
        success: false,
        message: "Only HR Admin or System Admin can perform this action"
      });
    }

    req.userRole = user.employeeType;
    next();
  } catch (error) {
    console.error("HR Admin authorization error:", error);
    res.status(500).json({
      success: false,
      message: "Authorization check failed",
      error: error.message
    });
  }
};

/**
 * Check if user is HR
 */
const authorizeHR = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Not authenticated"
      });
    }

    const user = await User.findById(req.user._id).select(
      "employeeType isSuperUser roles"
    );

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "User not found"
      });
    }

    const isHR =
      user.isSuperUser ||
      user.employeeType === "HR" ||
      user.employeeType === "HR Admin" ||
      user.employeeType === "HR User" ||
      user.employeeType === "Admin" ||
      user.employeeType === "System Admin" ||
      (user.roles && 
        user.roles.some(role => 
          ["HR", "HR Admin", "HR User", "Admin", "System Admin"].includes(role)
        ));

    if (!isHR) {
      return res.status(403).json({
        success: false,
        message: "Only HR personnel can perform this action"
      });
    }

    req.userRole = user.employeeType;
    next();
  } catch (error) {
    console.error("HR authorization error:", error);
    res.status(500).json({
      success: false,
      message: "Authorization check failed",
      error: error.message
    });
  }
};

module.exports = {
  authorizeRole,
  authorizeHRAdmin,
  authorizeHR
};
