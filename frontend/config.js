

(function () {
  const hostname = window.location.hostname;

  const isLocal =
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    window.location.protocol === "file:";

  const NISG_API_ORIGIN = isLocal
    ? "http://localhost:5000"
    : "https://saral.nisg.org";

  // Global variables — sabhi pages use kar sakte hain
  window.NISG_API_ORIGIN = NISG_API_ORIGIN;
  
  window.API_BASE = NISG_API_ORIGIN + "/api";

  console.log("[NISG Config] Environment:", isLocal ? "LOCAL" : "PRODUCTION");
  console.log("[NISG Config] API Base:", window.API_BASE);
})();