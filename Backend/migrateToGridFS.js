/**
 * migrateToGridFS.js
 * ─────────────────────────────────────────────────────────────────────────────
 * ONE-TIME migration script: moves existing MongoFile Buffer documents into
 * MongoDB GridFS ("documents" bucket) and updates each document with the new
 * `gridfsId` field.
 *
 * IDEMPOTENT:
 *   Documents that already have a `gridfsId` are skipped automatically.
 *   Safe to run multiple times.
 *
 * Usage:
 *   node migrateToGridFS.js
 *
 * After running:
 *   1. Verify `documents.files` and `documents.chunks` are populated in Atlas.
 *   2. Verify that no MongoFile document still has a `data` Buffer field:
 *      db.mongofiles.find({ data: { $exists: true } }).count()
 *   3. Run this script again — it should report "0 documents to migrate".
 * ─────────────────────────────────────────────────────────────────────────────
 */

"use strict";

// ─────────────────────────────────────────────
// Load .env — mirrors server.js fallback logic
// ─────────────────────────────────────────────
const fs = require("fs");
const path = require("path");

const backendEnvPath = path.resolve(__dirname, ".env");
const rootEnvPath    = path.resolve(__dirname, "..", ".env");

if (fs.existsSync(backendEnvPath)) {
  require("dotenv").config({ path: backendEnvPath });
  console.log("📄 Loaded .env from:", backendEnvPath);
} else if (fs.existsSync(rootEnvPath)) {
  require("dotenv").config({ path: rootEnvPath });
  console.log("📄 Loaded .env from:", rootEnvPath);
} else {
  require("dotenv").config();
  console.log("📄 Loaded .env from default (cwd)");
}

const mongoose = require("mongoose");
const { Readable } = require("stream");
const dns = require("dns");

// ─────────────────────────────────────────────
// Config
// ─────────────────────────────────────────────

// Accept both MONGO_URI (used by server.js) and MONGODB_URI (in .env.example)
const MONGO_URI = process.env.MONGO_URI || process.env.MONGODB_URI;
const BUCKET_NAME = "documents";
const BATCH_SIZE = 10; // process N docs at a time to avoid memory spikes

// ─────────────────────────────────────────────
// Connect (mirrors db.js logic)
// ─────────────────────────────────────────────

async function connect() {
  if (!MONGO_URI) {
    throw new Error(
      "MongoDB URI not found. Please set MONGO_URI (or MONGODB_URI) in your .env file.\n" +
      "  Searched: " + backendEnvPath + "\n" +
      "        and: " + rootEnvPath
    );
  }

  if (
    MONGO_URI.startsWith("mongodb+srv://") &&
    process.env.DISABLE_NODE_DNS_OVERRIDE !== "true"
  ) {
    const raw = process.env.NODE_DNS_SERVERS || "1.1.1.1,8.8.8.8";
    const servers = raw.split(",").map((s) => s.trim()).filter(Boolean);
    if (servers.length) dns.setServers(servers);
  }

  mongoose.set("strictQuery", true);
  await mongoose.connect(MONGO_URI);
  console.log("✅ Connected to MongoDB");
}

// ─────────────────────────────────────────────
// GridFS helpers
// ─────────────────────────────────────────────

function getBucket(db) {
  return new mongoose.mongo.GridFSBucket(db, {
    bucketName: BUCKET_NAME,
    chunkSizeBytes: 255 * 1024,
  });
}

/**
 * Stream a Buffer into GridFS and return the new GridFS file ObjectId.
 * @param {GridFSBucket} bucket
 * @param {Buffer}       buffer
 * @param {string}       filename
 * @param {Object}       metadata
 * @returns {Promise<ObjectId>}
 */
function uploadBufferToGridFS(bucket, buffer, filename, metadata) {
  return new Promise((resolve, reject) => {
    const uploadStream = bucket.openUploadStream(filename, {
      metadata,
      contentType: metadata.mimeType || "application/octet-stream",
    });

    const readable = Readable.from(buffer);

    readable.on("error", reject);
    uploadStream.on("error", reject);
    uploadStream.on("finish", () => resolve(uploadStream.id));

    readable.pipe(uploadStream);
  });
}

// ─────────────────────────────────────────────
// Raw collection access (bypass Mongoose schema
// so we can read the old `data` Buffer field)
// ─────────────────────────────────────────────

function getCollection(db) {
  return db.collection("mongofiles");
}

// ─────────────────────────────────────────────
// Migration
// ─────────────────────────────────────────────

async function migrate() {
  await connect();

  const db = mongoose.connection.db;
  const collection = getCollection(db);
  const bucket = getBucket(db);

  // Count documents that still have a Buffer `data` field and NO `gridfsId`
  const total = await collection.countDocuments({
    data: { $exists: true },
    gridfsId: { $exists: false },
  });

  console.log(`\n📦 Documents to migrate: ${total}`);

  if (total === 0) {
    console.log("✅ Nothing to migrate — all documents are already GridFS-backed.\n");
    await mongoose.disconnect();
    return;
  }

  let migrated = 0;
  let skipped = 0;
  let errors = 0;

  // Process in batches to avoid loading all buffers into memory at once
  const cursor = collection.find({
    data: { $exists: true },
    gridfsId: { $exists: false },
  });

  const batch = [];

  const processBatch = async (docs) => {
    for (const doc of docs) {
      try {
        // ── Idempotency check ─────────────────────────────────────────────
        if (doc.gridfsId) {
          console.log(`  ⏭  Skip (already migrated): ${doc._id}`);
          skipped++;
          continue;
        }

        if (!doc.data || !Buffer.isBuffer(doc.data.buffer ?? doc.data)) {
          console.warn(`  ⚠️  Skip (no buffer data): ${doc._id}`);
          skipped++;
          continue;
        }

        // BSON Binary → Node Buffer
        const buffer =
          doc.data instanceof Buffer ? doc.data : Buffer.from(doc.data.buffer || doc.data);

        const metadata = {
          originalName: doc.originalName || "unknown",
          mimeType: doc.mimeType || "application/octet-stream",
          category: doc.category || "other",
          uploadedBy: doc.uploadedBy?.toString() || null,
          migratedAt: new Date().toISOString(),
          ...(doc.metadata || {}),
        };

        // ── Upload to GridFS ──────────────────────────────────────────────
        const gridfsId = await uploadBufferToGridFS(
          bucket,
          buffer,
          doc.originalName || `file_${doc._id}`,
          metadata
        );

        // ── Update MongoFile doc: set gridfsId, UNSET data ───────────────
        await collection.updateOne(
          { _id: doc._id },
          {
            $set: { gridfsId },
            $unset: { data: "" },          // Remove the old Buffer field
          }
        );

        migrated++;
        console.log(
          `  ✅ Migrated [${migrated}/${total}]: ${doc.originalName} (${doc._id}) → GridFS ${gridfsId}`
        );
      } catch (err) {
        errors++;
        console.error(`  ❌ Error migrating ${doc._id}:`, err.message);
      }
    }
  };

  // Stream cursor in batches
  for await (const doc of cursor) {
    batch.push(doc);
    if (batch.length >= BATCH_SIZE) {
      await processBatch(batch.splice(0, BATCH_SIZE));
    }
  }

  // Process remaining docs in the last partial batch
  if (batch.length > 0) {
    await processBatch(batch);
  }

  // ─────────────────────────────────────────────
  // Post-migration verification
  // ─────────────────────────────────────────────
  console.log("\n─────────────────────────────────────────────");
  console.log("📊 Migration summary");
  console.log(`   Migrated : ${migrated}`);
  console.log(`   Skipped  : ${skipped}`);
  console.log(`   Errors   : ${errors}`);
  console.log("─────────────────────────────────────────────");

  // Verify no Buffer documents remain
  const remaining = await collection.countDocuments({
    data: { $exists: true },
    gridfsId: { $exists: false },
  });

  if (remaining === 0) {
    console.log("✅ Verification passed: no legacy Buffer documents remain.\n");
  } else {
    console.warn(
      `⚠️  Verification: ${remaining} document(s) still have Buffer data and no gridfsId.\n` +
        "   Re-run this script to retry failed documents.\n"
    );
  }

  // Verify documents.files and documents.chunks were created
  const collections = await db.listCollections().toArray();
  const names = collections.map((c) => c.name);

  const hasFiles = names.includes(`${BUCKET_NAME}.files`);
  const hasChunks = names.includes(`${BUCKET_NAME}.chunks`);

  console.log(`📁 ${BUCKET_NAME}.files  collection: ${hasFiles ? "✅ exists" : "❌ NOT FOUND"}`);
  console.log(`📁 ${BUCKET_NAME}.chunks collection: ${hasChunks ? "✅ exists" : "❌ NOT FOUND"}`);

  if (hasFiles) {
    const fileCount = await db.collection(`${BUCKET_NAME}.files`).countDocuments();
    console.log(`   → ${fileCount} file(s) stored in GridFS`);
  }

  console.log("\n🎉 Migration complete.\n");

  await mongoose.disconnect();
}

// ─────────────────────────────────────────────
// Entry point
// ─────────────────────────────────────────────

migrate().catch((err) => {
  console.error("❌ Migration failed:", err);
  process.exit(1);
});
