const path = require("path");
const fs = require("fs");

// Load env
const backendEnvPath = path.resolve(__dirname, ".env");
const rootEnvPath = path.resolve(__dirname, "..", ".env");

if (fs.existsSync(backendEnvPath)) {
  require("dotenv").config({ path: backendEnvPath });
} else if (fs.existsSync(rootEnvPath)) {
  require("dotenv").config({ path: rootEnvPath });
} else {
  require("dotenv").config();
}

const { connectDb } = require("./src/config/db");
const User = require("./src/models/User");

async function seedSuperAdmin() {
  try {
    await connectDb(process.env.MONGO_URI);

    // Check if super admin already exists
    const existingSuperAdmin = await User.findOne({ isSuperUser: true });
    
    if (existingSuperAdmin) {
      console.log("✅ Super Admin already exists");
      console.log("Email:", existingSuperAdmin.email);
      console.log("Password: (hashed, cannot display)");
      process.exit(0);
    }

    // Create super admin
    const superAdmin = new User({
      email: "admin@nisg.com",
      password: "Admin@123456",
      employeeName: "Super Admin",
      employeeType: "Admin",
      isSuperUser: true,
      createdBy: null
    });

    await superAdmin.save();

    console.log("✅ Super Admin created successfully!");
    console.log("\n📋 SUPER ADMIN CREDENTIALS:");
    console.log("========================");
    console.log("Email: admin@nisg.com");
    console.log("Password: Admin@123456");
    console.log("========================\n");
    console.log("⚠️ IMPORTANT: Change this password immediately after first login!");
    
    process.exit(0);
  } catch (err) {
    console.error("❌ Error seeding super admin:", err);
    process.exit(1);
  }
}

seedSuperAdmin();
