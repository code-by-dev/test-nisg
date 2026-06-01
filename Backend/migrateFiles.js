require("dotenv").config();
const mongoose = require("mongoose");
const fs = require("fs");
const path = require("path");
const mime = require("mime-types");

// Models
const MongoFile = require("./src/models/MongoFile");
const JobApplication = require("./src/models/JobApplication");
const OnboardingSubmission = require("./src/models/OnboardingSubmission");
const User = require("./src/models/User");
const ProjectCode = require("./src/models/ProjectCode");
const ProjectCodeRequest = require("./src/models/ProjectCodeRequest");
const Invoice = require("./src/models/Invoice");
const FileUpload = require("./src/models/FileUpload");

// MongoDB Connection
const MONGODB_URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/nisg_hr_portal";

const UPLOADS_DIR = path.join(__dirname, "uploads");

// Helper to determine full disk path
const getDiskPath = (dbPath) => {
  if (!dbPath) return null;
  if (dbPath.startsWith("mongofile:") || dbPath.startsWith("/api/files/view/")) return null; // Already migrated

  // Handle paths like "/uploads/onboarding/xyz.pdf", "resumes/xyz.pdf"
  let relativePath = dbPath;
  if (relativePath.startsWith("/uploads/")) {
    relativePath = relativePath.replace("/uploads/", "");
  } else if (relativePath.startsWith("uploads/")) {
    relativePath = relativePath.replace("uploads/", "");
  }

  // Handle absolute paths (very old ones might be absolute)
  if (path.isAbsolute(relativePath)) {
    if (fs.existsSync(relativePath)) return relativePath;
    const baseName = path.basename(relativePath);
    
    // Attempt to guess folder
    const folders = ["resumes", "onboarding", "profile", "work_orders", "invoices", "project_document", "offer_letter"];
    for (const f of folders) {
      const p = path.join(UPLOADS_DIR, f, baseName);
      if (fs.existsSync(p)) return p;
    }
  }

  const fullPath = path.join(UPLOADS_DIR, relativePath);
  return fs.existsSync(fullPath) ? fullPath : null;
};

const migrateFileToMongo = async (filePath, originalName, category, entityType, entityId) => {
  if (!fs.existsSync(filePath)) return null;

  try {
    const buffer = fs.readFileSync(filePath);
    const size = fs.statSync(filePath).size;
    const mimeType = mime.lookup(filePath) || "application/octet-stream";
    const name = originalName || path.basename(filePath);

    const mongoFile = new MongoFile({
      originalName: name,
      mimeType,
      size,
      data: buffer,
      category,
      relatedEntityType: entityType,
      relatedEntityId: entityId,
    });

    const saved = await mongoFile.save();
    console.log(`[MIGRATED] ${name} -> MongoFile ID: ${saved._id}`);
    return saved._id;
  } catch (err) {
    console.error(`[ERROR migrating ${filePath}]:`, err.message);
    return null;
  }
};

async function runMigration() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log("Connected to MongoDB for Migration");

    let totalMigrated = 0;

    // 1. Job Applications (Resumes & Extra Docs)
    console.log("--- Migrating Job Applications ---");
    const jobs = await JobApplication.find({});
    for (const job of jobs) {
      let updated = false;

      // Resume
      if (job.resumePath && !job.resumePath.startsWith("mongofile:")) {
        const diskPath = getDiskPath(job.resumePath);
        if (diskPath) {
          const newId = await migrateFileToMongo(diskPath, job.resumeFileName, "resume", "JobApplication", job._id);
          if (newId) {
            job.resumePath = `mongofile:${newId}`;
            updated = true;
          }
        }
      }

      // Extra Docs
      if (job.extraDocuments && job.extraDocuments.length > 0) {
        for (let doc of job.extraDocuments) {
          if (doc.path && !doc.path.startsWith("mongofile:")) {
            const diskPath = getDiskPath(doc.path);
            if (diskPath) {
              const newId = await migrateFileToMongo(diskPath, doc.fileName, "resume", "JobApplication", job._id);
              if (newId) {
                doc.path = `mongofile:${newId}`;
                updated = true;
              }
            }
          }
        }
      }

      if (updated) {
        await job.save();
        totalMigrated++;
      }
    }

    // 2. Onboarding Submissions
    console.log("--- Migrating Onboarding Documents ---");
    const onboardings = await OnboardingSubmission.find({});
    for (const ob of onboardings) {
      let updated = false;
      if (ob.documents && ob.documents.length > 0) {
        for (let doc of ob.documents) {
          if (doc.fileUrl && !doc.fileUrl.startsWith("/api/files/view/")) {
            const diskPath = getDiskPath(doc.fileUrl);
            if (diskPath) {
              const newId = await migrateFileToMongo(diskPath, doc.fileName, "onboarding", "OnboardingSubmission", ob._id);
              if (newId) {
                doc.fileUrl = `/api/files/view/${newId}`;
                updated = true;
              }
            }
          }
        }
      }
      if (updated) {
        await ob.save();
        totalMigrated++;
      }
    }

    // 3. Profiles
    console.log("--- Migrating Profile Pictures ---");
    const users = await User.find({ profilePic: { $exists: true, $ne: "" } });
    for (const user of users) {
      if (user.profilePic && !user.profilePic.startsWith("mongofile:") && !user.profilePic.startsWith("http")) {
        const diskPath = getDiskPath(user.profilePic);
        if (diskPath) {
          const newId = await migrateFileToMongo(diskPath, path.basename(diskPath), "profile", "User", user._id);
          if (newId) {
            user.profilePic = `mongofile:${newId}`;
            await user.save();
            totalMigrated++;
          }
        }
      }
    }

    // 4. Invoices
    console.log("--- Migrating Invoices ---");
    const invoices = await Invoice.find({});
    for (const inv of invoices) {
      if (inv.invoiceFilePath && !inv.invoiceFilePath.startsWith("/api/files/view/")) {
        const diskPath = getDiskPath(inv.invoiceFilePath);
        if (diskPath) {
          const newId = await migrateFileToMongo(diskPath, path.basename(diskPath), "invoice", "Invoice", inv._id);
          if (newId) {
            inv.invoiceFilePath = `/api/files/view/${newId}`;
            await inv.save();
            totalMigrated++;
          }
        }
      }
    }

    // 5. FileUploads (Legacy General Files)
    console.log("--- Migrating FileUploads (General) ---");
    const oldFiles = await FileUpload.find({ status: { $ne: "deleted" } });
    for (const oldFile of oldFiles) {
      if (oldFile.filePath && !oldFile.filePath.startsWith("migrated:")) {
        const diskPath = getDiskPath(oldFile.filePath);
        if (diskPath) {
          const newId = await migrateFileToMongo(diskPath, oldFile.originalFileName, oldFile.category || "other", "Other", oldFile._id);
          if (newId) {
            oldFile.filePath = `migrated:${newId}`; // Mark as migrated
            await oldFile.save();
            totalMigrated++;
          }
        }
      }
    }

    console.log(`\n=== MIGRATION COMPLETE ===`);
    console.log(`Successfully migrated ${totalMigrated} entities/files to MongoDB.`);
    
    process.exit(0);
  } catch (err) {
    console.error("Migration script error:", err);
    process.exit(1);
  }
}

runMigration();
