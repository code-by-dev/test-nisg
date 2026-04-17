const express = require("express");
const path = require("path");
const fs = require("fs");
const multer = require("multer");
const {
  getProfile,
  updateProfileName,
  updateProfilePassword,
  uploadProfilePicture,
} = require("../controllers/profileController");

const uploadDir = path.join(__dirname, "..", "..", "uploads", "profile");
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const uid = req._profileUserId || "anon";
    const ext = path.extname(file.originalname || "") || ".jpg";
    cb(null, `${uid}-${Date.now()}${ext}`);
  },
});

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
