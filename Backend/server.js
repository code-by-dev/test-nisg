const fs = require("fs");
const path = require("path");

const backendEnvPath = path.resolve(__dirname, ".env");
const rootEnvPath = path.resolve(__dirname, "..", ".env");

if (fs.existsSync(backendEnvPath)) {
  require("dotenv").config({ path: backendEnvPath });
} else if (fs.existsSync(rootEnvPath)) {
  require("dotenv").config({ path: rootEnvPath });
} else {
  require("dotenv").config();
}

const { createApp } = require("./src/app");
const { connectDb } = require("./src/config/db");

async function start() {
	  const port = process.env.PORT || 5000;

  try {
    await connectDb(process.env.MONGO_URI);
    console.log("MongoDB Atlas Connected");
  } catch (err) {
    console.error("DB connection failed:", err.message);
  }

  const app = createApp();

  // Health Check Routes
  app.get("/", (req, res) => {
    res.status(200).send("Saral Backend is Running");
  });

  app.get("/api", (req, res) => {
    res.status(200).json({
      status: "success",
      message: "Saral API is running",
    });
  });

  app.listen(port, "0.0.0.0", () => {
    console.log(`Server running on port ${port}`);
  });
}

start();
