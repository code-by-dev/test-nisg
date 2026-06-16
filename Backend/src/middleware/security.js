const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const cors = require("cors");

// ===========================
// SECURITY HEADERS - HELMET
// ===========================

const helmetConfig = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", "data:"],
      fontSrc: ["'self'"],
      connectSrc: ["'self'"],
      mediaSrc: ["'none'"],
      objectSrc: ["'none'"],
      frameSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"]
    }
  },
  referrerPolicy: { policy: "strict-origin-when-cross-origin" },
  hsts: {
    maxAge: 31536000, // 1 year
    includeSubDomains: true,
    preload: true
  },
  noSniff: true,
  xssFilter: true,
  frameguard: { action: "deny" },
  hidePoweredBy: true
});

// ===========================
// CORS CONFIGURATION
// ===========================

const corsOptions = {
  origin: (origin, callback) => {
    const allowedOrigins = [
      "http://127.0.0.1:5500",
      "http://localhost:5500",
      "http://127.0.0.1:5501",
      "http://localhost:5501",
      "http://43.231.249.169:9461",
      "https://saral.nisg.org",
      "http://saral.nisg.org",
      process.env.FRONTEND_URL
    ].filter(Boolean);

    // Allow requests with no origin (mobile apps, curl requests)
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    // During development, allow localhost origins flexibly
    if (process.env.NODE_ENV !== "production") {
      if (typeof origin === "string" && (origin.startsWith("http://localhost") || origin.startsWith("http://127.0.0.1"))) {
        console.warn(`[CORS] Allowing development origin: ${origin}`);
        return callback(null, true);
      }

      // Allow explicit wildcard via env for local testing: FRONTEND_URL='*'
      if (process.env.FRONTEND_URL === "*" || process.env.FRONTEND_URL === "all") {
        console.warn(`[CORS] FRONTEND_URL=${process.env.FRONTEND_URL} - allowing origin: ${origin}`);
        return callback(null, true);
      }
    }

    console.warn(`[CORS] Blocking origin: ${origin}`);
    callback(new Error("Not allowed by CORS"));
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "nisg-actor", "x-requested-with", "x-user-role", "X-User-Role"],
  maxAge: 86400 // 24 hours
};

// ===========================
// RATE LIMITING
// ===========================

// General rate limiter
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 500, // Limit each IP to 100 requests per windowMs
  message: "Too many requests from this IP, please try again later.",
  standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
  legacyHeaders: false, // Disable the `X-RateLimit-*` headers
  skip: (req) => {
    // Skip rate limiting for health check endpoints
    return req.path === "/" || req.path === "/api";
  }
});

// Auth rate limiter (strict for login/upload)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 50, // Limit each IP to 5 requests per windowMs
  message: "Too many authentication attempts, please try again later.",
  skipSuccessfulRequests: true, // Don't count successful requests
  standardHeaders: true,
  legacyHeaders: false
});

// Upload rate limiter
const uploadLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 20, // Limit each IP to 20 uploads per hour
  message: "Too many file uploads, please try again later.",
  standardHeaders: true,
  legacyHeaders: false
});

// Download rate limiter
const downloadLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 100, // Limit each IP to 100 downloads per hour
  message: "Too many downloads, please try again later.",
  standardHeaders: true,
  legacyHeaders: false
});

// ===========================
// REQUEST VALIDATION MIDDLEWARE
// ===========================

/**
 * Validate request method and content type
 */
const validateRequest = (req, res, next) => {
  // Check valid HTTP method
  const validMethods = ["GET", "POST", "PUT", "DELETE", "PATCH", "HEAD", "OPTIONS"];
  if (!validMethods.includes(req.method)) {
    return res.status(405).json({
      success: false,
      message: "Method not allowed"
    });
  }

  // Validate content type for POST/PUT/PATCH
  if (["POST", "PUT", "PATCH"].includes(req.method)) {
    const contentType = req.get("content-type");

    // Allow json, multipart (file uploads), url-encoded forms, and text/plain
    if (
      contentType &&
      !contentType.includes("application/json") &&
      !contentType.includes("multipart/form-data") &&
      !contentType.includes("application/x-www-form-urlencoded") &&
      !contentType.includes("text/plain")
    ) {
      return res.status(415).json({
        success: false,
        message: "Unsupported media type. Use application/json or multipart/form-data"
      });
    }
  }

  next();
};

/**
 * Sanitize request headers and prevent injection
 */
const sanitizeHeaders = (req, res, next) => {
  // Remove dangerous headers
  delete req.headers["x-forwarded-proto"];
  delete req.headers["x-forwarded-host"];

  // Validate authorization header
  if (req.headers.authorization) {
    const auth = req.headers.authorization;

    // Must be Bearer token
    if (!auth.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Invalid authorization header format"
      });
    }
  }

  next();
};

/**
 * Log security events
 */
const securityLogger = (req, res, next) => {
  // Log suspicious patterns
  const suspiciousPatterns = [
    /\.\.\//, // Path traversal
    /<script/, // Script injection
    /onclick=/, // Event handler injection
    /union\s+select/i, // SQL injection
    /drop\s+table/i, // SQL injection
    /';.*--/, // SQL injection
    /exec\s*\(/, // Code execution
    /eval\s*\(/ // Code execution
  ];

  const queryString = JSON.stringify(req.query);
  const bodyString = req.method !== "GET" ? JSON.stringify(req.body) : "";

  suspiciousPatterns.forEach((pattern) => {
    if (pattern.test(queryString) || pattern.test(bodyString)) {
      console.warn(`🚨 Suspicious request from ${req.ip}:`, {
        method: req.method,
        path: req.path,
        query: req.query,
        body: req.body
      });
    }
  });

  next();
};

// ===========================
// ERROR HANDLER MIDDLEWARE
// ===========================

const securityErrorHandler = (err, req, res, next) => {
  // Handle multer errors
  if (err.code === "LIMIT_FILE_SIZE") {
    return res.status(413).json({
      success: false,
      message: "File too large. Maximum size is 5MB"
    });
  }

  if (err.code === "LIMIT_FILE_COUNT") {
    return res.status(400).json({
      success: false,
      message: "Only one file allowed per upload"
    });
  }

  if (err.code === "LIMIT_UNEXPECTED_FILE") {
    return res.status(400).json({
      success: false,
      message: "Unexpected file field"
    });
  }

  // Handle multer field errors
  if (err.code === "LIMIT_PART_COUNT") {
    return res.status(400).json({
      success: false,
      message: "Too many parts in request"
    });
  }

  // Handle rate limiter errors
  if (err.status === 429) {
    return res.status(429).json({
      success: false,
      message: "Too many requests"
    });
  }

  // Handle file validation errors
  if (err.message && err.message.includes("Invalid file")) {
    return res.status(400).json({
      success: false,
      message: err.message
    });
  }

  // Generic error
  console.error("Security error:", err);
  res.status(500).json({
    success: false,
    message: "Internal server error"
  });
};

module.exports = {
  helmetConfig,
  corsOptions,
  generalLimiter,
  authLimiter,
  uploadLimiter,
  downloadLimiter,
  validateRequest,
  sanitizeHeaders,
  securityLogger,
  securityErrorHandler
};
