const express = require("express");
const multer = require("multer");
const {
  getProfile,
  updateProfileName,
  updateProfilePassword,
  uploadProfilePicture,
} = require("../controllers/profileController");

// Memory storage — files go to MongoDB, not disk
const storage = multer.memoryStorage();

const upload = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!/^image\//i.test(file.mimetype)) {
      return cb(new Error("Only image files are allowed"));
    }
    cb(null, true);
  },
});

const router = express.Router();

function captureUserIdForFilename(req, _res, next) {
  const jwt = require("jsonwebtoken");
  const SECRET_KEY = process.env.JWT_SECRET || "your-secret-key-change-in-production";
  const token = req.headers.authorization?.split(" ")[1];
  if (token) {
    try {
      const decoded = jwt.verify(token, SECRET_KEY);
      req._profileUserId = String(decoded.userId || "user");
    } catch {
      req._profileUserId = "user";
    }
  }
  next();
}

router.get("/", getProfile);
router.put("/name", updateProfileName);
router.put("/password", updateProfilePassword);
router.post("/picture", captureUserIdForFilename, upload.single("profilePic"), uploadProfilePicture);

module.exports = router;
