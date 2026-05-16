const jwt = require("jsonwebtoken");
const User = require("../models/User");

const SECRET_KEY = process.env.JWT_SECRET || "your-secret-key-change-in-production";

const protect = async (req, res, next) => {
  let token;

  if (req.headers.authorization && req.headers.authorization.startsWith("Bearer")) {
    try {
      token = req.headers.authorization.split(" ")[1];
      const decoded = jwt.verify(token, SECRET_KEY);
      
      req.user = await User.findById(decoded.userId).select("-password");
      if (!req.user) {
        return res.status(401).json({ success: false, message: "User not found" });
      }
      
      // Get the role from header (if provided by frontend) or fall back to DB employeeType
      const requestedRole = req.headers["x-user-role"];
      const userRoles = req.user.roles || [req.user.employeeType];
      
      if (requestedRole && userRoles.includes(requestedRole)) {
        req.userRole = requestedRole;
      } else {
        req.userRole = req.user.employeeType || "HR User";
      }
      
      next();
    } catch (error) {
      console.error("Auth Error:", error.message);
      res.status(401).json({ success: false, message: "Not authorized, token failed" });
    }
  } else if (!token) {
    res.status(401).json({ success: false, message: "Not authorized, no token" });
  }
};

module.exports = { protect };
