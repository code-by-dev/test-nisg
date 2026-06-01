// ===========================
// PM2 ECOSYSTEM CONFIGURATION
// Production-ready PM2 config for Node.js HR application
// ===========================

module.exports = {
  apps: [
    {
      // Application name
      name: "nisg-hr-backend",
      
      // Entry point
      script: "./Backend/server.js",
      
      // Working directory
      cwd: "./",
      
      // ===========================
      // CLUSTER MODE (LOAD BALANCING)
      // ===========================
      instances: "max", // Use all available CPU cores
      exec_mode: "cluster", // Cluster mode for better performance
      
      // ===========================
      // RESTART POLICIES
      // ===========================
      autorestart: true, // Auto-restart if process crashes
      watch: false, // Don't watch for file changes (set true only in dev)
      ignore_watch: ["node_modules", "uploads", "logs"],
      max_restarts: 10, // Max restarts within window
      min_uptime: "10s", // Min uptime before restart
      max_memory_restart: "500M", // Restart if memory exceeds 500MB
      
      // ===========================
      // ENVIRONMENT VARIABLES
      // ===========================
      env: {
        NODE_ENV: "production",
        PORT: 5000,
        LOG_LEVEL: "info"
      },
      
      // ===========================
      // LOGGING
      // ===========================
      out_file: "./logs/out.log", // Standard output log
      error_file: "./logs/error.log", // Error output log
      log_date_format: "YYYY-MM-DD HH:mm:ss Z", // Log timestamp format
      
      // ===========================
      // GRACEFUL SHUTDOWN
      // ===========================
      kill_timeout: 5000, // Kill timeout in ms
      listen_timeout: 3000, // Time to wait for app to listen
      shutdown_with_message: true, // Use message event for shutdown
      
      // ===========================
      // ADVANCED OPTIONS
      // ===========================
      merge_logs: false, // Merge stdout/stderr into one file
      combine_logs: true, // Combine logs across instances
      
      // ===========================
      // MONITORING
      // ===========================
      max_memory_restart: "500M",
      node_args: "--max-old-space-size=512", // Node memory limit
      
      // ===========================
      // ERROR HANDLING
      // ===========================
      error_file: "./logs/error.log",
      output: "./logs/out.log",
    }
  ],

  // ===========================
  // DEPLOY CONFIGURATION
  // ===========================
  deploy: {
    production: {
      user: "ubuntu", // SSH user (change to your server user)
      host: "43.231.249.169", // Server IP/domain (change to your server)
      port: 22, // SSH port
      key: "/home/user/.ssh/id_rsa", // SSH key path
      ref: "origin/main", // Git branch
      repo: "git@github.com:your-repo/NISG-HR-Homepage.git", // Git repo (update this)
      path: "/var/www/nisg-hr", // Deployment path on server
      "post-deploy": "npm install && npm run build && pm2 reload ecosystem.config.js --env production",
      "pre-deploy-local": "echo 'Deploying to production'",
      "env": {
        NODE_ENV: "production",
        PORT: 5000
      }
    },
    
    staging: {
      user: "ubuntu",
      host: "your-staging-server.com", // Change to your staging server
      port: 22,
      key: "/home/user/.ssh/id_rsa",
      ref: "origin/develop",
      repo: "git@github.com:your-repo/NISG-HR-Homepage.git",
      path: "/var/www/nisg-hr-staging",
      "post-deploy": "npm install && pm2 reload ecosystem.config.js --env staging",
      "env": {
        NODE_ENV: "staging",
        PORT: 5001
      }
    }
  }
};

// ===========================
// USAGE INSTRUCTIONS
// ===========================
/*

1. INSTALL PM2 GLOBALLY:
   sudo npm install -g pm2

2. START APPLICATION:
   pm2 start pm2.config.js --env production

3. SAVE PM2 STATE:
   pm2 save
   pm2 startup

4. MONITOR APPLICATIONS:
   pm2 monit
   pm2 logs
   pm2 logs nisg-hr-backend
   pm2 logs nisg-hr-backend --tail 100

5. VIEW STATUS:
   pm2 list
   pm2 info nisg-hr-backend

6. UPDATE/RESTART:
   pm2 reload pm2.config.js --env production  # Zero-downtime reload
   pm2 restart pm2.config.js --env production # Full restart

7. STOP/DELETE:
   pm2 stop nisg-hr-backend
   pm2 delete nisg-hr-backend
   pm2 flush  # Clear all logs

8. AUTO-START ON SYSTEM REBOOT:
   pm2 save
   pm2 startup ubuntu -u ubuntu --hp /home/ubuntu
   # Then run the command output by the above

9. DEPLOY WITH GIT:
   pm2 deploy ecosystem.config.js production setup
   pm2 deploy ecosystem.config.js production update

*/
