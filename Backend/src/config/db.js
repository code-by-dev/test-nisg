const mongoose = require("mongoose");
const dns = require("dns");

async function connectDb(mongoUri) {
  if (!mongoUri) {
    throw new Error("MONGO_URI is missing in environment");
  }

  // Workaround for some Windows/network DNS setups where Node's default DNS
  // resolver fails SRV lookups (mongodb+srv) with ECONNREFUSED, while OS tools
  // (nslookup/Resolve-DnsName) still work.
  if (mongoUri.startsWith("mongodb+srv://") && 
		process.env.DISABLE_NODE_DNS_OVERRIDE !== "true") {
    const raw = process.env.NODE_DNS_SERVERS || "1.1.1.1,8.8.8.8";
    const servers = raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (servers.length) dns.setServers(servers);
  }

  mongoose.set("strictQuery", true);
  await mongoose.connect(mongoUri);
}

module.exports = { connectDb };

