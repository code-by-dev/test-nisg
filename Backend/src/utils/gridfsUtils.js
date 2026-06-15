/**
 * gridfsUtils.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Native MongoDB GridFSBucket utility for the "documents" bucket.
 *
 * Design choices:
 *  - Lazy initialization: the bucket is created on first use, after Mongoose
 *    has already connected, so there is no race-condition on startup.
 *  - All helpers are async and return Promises so callers can use async/await.
 *  - NO external packages (multer-gridfs-storage / gridfs-stream) are used.
 *    Only the native mongodb driver that ships with Mongoose is used.
 * ─────────────────────────────────────────────────────────────────────────────
 */

const mongoose = require("mongoose");
const { Readable } = require("stream");

const BUCKET_NAME = "documents";

// ─────────────────────────────────────────────
// Lazy bucket accessor
// ─────────────────────────────────────────────

/** @type {import('mongodb').GridFSBucket | null} */
let _bucket = null;

/**
 * Returns (and lazily initialises) the GridFSBucket instance.
 * Must be called after Mongoose has connected to MongoDB.
 * @returns {import('mongodb').GridFSBucket}
 */
function getGridFSBucket() {
  if (!_bucket) {
    const db = mongoose.connection.db;
    if (!db) {
      throw new Error(
        "MongoDB connection is not yet established. " +
          "Call getGridFSBucket() only after connectDb() resolves."
      );
    }
    _bucket = new mongoose.mongo.GridFSBucket(db, {
      bucketName: BUCKET_NAME,
      chunkSizeBytes: 255 * 1024, // 255 KB chunks (GridFS default)
    });
  }
  return _bucket;
}

/**
 * Resets the cached bucket (useful in tests or after reconnection).
 */
function resetBucket() {
  _bucket = null;
}

// ─────────────────────────────────────────────
// Upload
// ─────────────────────────────────────────────

/**
 * Stream a Buffer (from multer memoryStorage) into GridFS.
 *
 * @param {Buffer}  buffer        - File buffer from req.file.buffer
 * @param {string}  filename      - Stored filename (can be sanitised/unique)
 * @param {Object}  [metadata]    - Extra key-value pairs stored alongside the file
 * @returns {Promise<import('mongodb').ObjectId>}  The GridFS file _id
 */
function saveBufferToGridFS(buffer, filename, metadata = {}) {
  return new Promise((resolve, reject) => {
    const bucket = getGridFSBucket();

    const uploadStream = bucket.openUploadStream(filename, {
      metadata,
      contentType: metadata.mimeType || "application/octet-stream",
    });

    const readable = Readable.from(buffer);

    readable.on("error", (err) => {
      reject(new Error(`Read stream error during GridFS upload: ${err.message}`));
    });

    uploadStream.on("error", (err) => {
      reject(new Error(`GridFS upload stream error: ${err.message}`));
    });

    uploadStream.on("finish", () => {
      resolve(uploadStream.id); // ObjectId of the stored file
    });

    readable.pipe(uploadStream);
  });
}

// ─────────────────────────────────────────────
// Download / Stream
// ─────────────────────────────────────────────

/**
 * Open a readable download stream for a GridFS file.
 * Pipe the returned stream directly to an HTTP response.
 *
 * @param {import('mongodb').ObjectId | string} gridfsId
 * @returns {import('stream').Readable}
 */
function openDownloadStream(gridfsId) {
  const bucket = getGridFSBucket();
  const objectId = toObjectId(gridfsId);
  return bucket.openDownloadStream(objectId);
}

// ─────────────────────────────────────────────
// File info
// ─────────────────────────────────────────────

/**
 * Fetch a single file's metadata from the GridFS `documents.files` collection.
 *
 * @param {import('mongodb').ObjectId | string} gridfsId
 * @returns {Promise<Object|null>}
 */
async function getGridFSFileInfo(gridfsId) {
  const bucket = getGridFSBucket();
  const objectId = toObjectId(gridfsId);

  const cursor = bucket.find({ _id: objectId });
  const files = await cursor.toArray();
  return files.length > 0 ? files[0] : null;
}

// ─────────────────────────────────────────────
// Delete
// ─────────────────────────────────────────────

/**
 * Delete a file (and all its chunks) from GridFS.
 * This MUST be called BEFORE deleting the MongoFile metadata document.
 *
 * @param {import('mongodb').ObjectId | string} gridfsId
 * @returns {Promise<void>}
 */
async function deleteFromGridFS(gridfsId) {
  const bucket = getGridFSBucket();
  const objectId = toObjectId(gridfsId);

  // Verify the file exists before attempting deletion
  const info = await getGridFSFileInfo(objectId);
  if (!info) {
    throw new Error(`GridFS file not found for id: ${gridfsId}`);
  }

  await bucket.delete(objectId);
}

// ─────────────────────────────────────────────
// Helper: safe ObjectId conversion
// ─────────────────────────────────────────────

/**
 * Convert a string or existing ObjectId to a mongoose ObjectId.
 * Throws a descriptive error for invalid values.
 *
 * @param {string | import('mongodb').ObjectId} id
 * @returns {import('mongodb').ObjectId}
 */
function toObjectId(id) {
  try {
    return new mongoose.Types.ObjectId(id);
  } catch {
    throw new Error(`Invalid ObjectId: "${id}"`);
  }
}

// ─────────────────────────────────────────────
// Exports
// ─────────────────────────────────────────────

module.exports = {
  BUCKET_NAME,
  getGridFSBucket,
  resetBucket,
  saveBufferToGridFS,
  openDownloadStream,
  getGridFSFileInfo,
  deleteFromGridFS,
  toObjectId,
};
