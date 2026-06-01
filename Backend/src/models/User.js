const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const UserSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      trim: true,
      lowercase: true,
      unique: true,
      required: true,
      index: true
    },
    password: {
      type: String,
      required: true
    },
    employeeName: {
      type: String,
      trim: true,
      required: true
    },
    phone: {
      type: String,
      trim: true
    },
    employeeCode: {
      type: String,
      trim: true
    },
    designation: {
      type: String,
      trim: true
    },
    employeeType: {
      type: String,
      // Holds the currently active role for the user.
      enum: [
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
      ],

      default: "HR",
      required: true,
    },
    roles: {
      type: [{
        type: String,
        enum: [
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
        ],
=======
          "BHR",
        ]

>>>>>>> 44928e6f2fd840b50695d2de5a07991efeb5c750
      }],
      default: [],
    },
    vendorRegistrationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "VendorRegistration",
      default: null,
    },
    isSuperUser: {
      type: Boolean,
      default: false
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },
    isActive: {
      type: Boolean,
      default: true
    },
    profilePic: {
      type: String,
      trim: true,
      default: "",
    },
    // OAuth email account for per-user email sending
    emailAccount: {
      provider: {
        type: String,
        enum: ["outlook", null],
        default: null,
      },
      emailAddress: { type: String, default: "" },
      accessToken: { type: String, default: "" },   // AES-256-GCM encrypted
      refreshToken: { type: String, default: "" },   // AES-256-GCM encrypted
      tokenExpiry: { type: Date, default: null },
      connectedAt: { type: Date, default: null },
    },
    projectSelectionCompleted: {
      type: Boolean,
      default: false
    },
    claimedProjectIds: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: "ProjectCode"
    }],
  },
  { timestamps: true }
);

// Hash password before saving + auto-fill roles
UserSchema.pre("save", async function () {
  // Auto-fill roles from employeeType for backward compatibility
  if (!this.roles || this.roles.length === 0) {
    this.roles = [this.employeeType || "HR"];
  }

  if (!this.isModified("password")) {
    return;
  }
  try {
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
  } catch (err) {
    throw err;
  }
});

// Method to compare password
UserSchema.methods.comparePassword = async function (plainPassword) {
  return await bcrypt.compare(plainPassword, this.password);
};

module.exports = mongoose.model("User", UserSchema);
