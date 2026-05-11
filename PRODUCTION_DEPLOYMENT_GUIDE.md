# Production Deployment Guide: Secure File Upload System

## Overview
This guide covers deploying the NISG HR Application with the secure file upload system on Ubuntu VPS with Nginx, PM2, and MongoDB.

---

## 1. SERVER SETUP

### Prerequisites
- Ubuntu 20.04+ LTS
- Node.js 18+
- MongoDB 5.0+
- Nginx 1.18+
- PM2 (process manager)

### Installation

```bash
# Update system
sudo apt-get update && sudo apt-get upgrade -y

# Install Node.js (using NodeSource repository)
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get install -y nodejs

# Install MongoDB
curl https://www.mongodb.org/static/pgp/server-5.0.asc | sudo apt-key add -
echo "deb [ arch=amd64,arm64 ] https://repo.mongodb.org/apt/ubuntu focal/mongodb-org/5.0 multiverse" | sudo tee /etc/apt/sources.list.d/mongodb-org-5.0.list
sudo apt-get update
sudo apt-get install -y mongodb-org
sudo systemctl start mongod
sudo systemctl enable mongod

# Install PM2 globally
sudo npm install -g pm2

# Install Nginx
sudo apt-get install -y nginx

# Install SSL certificates (Let's Encrypt)
sudo apt-get install -y certbot python3-certbot-nginx
```

---

## 2. APPLICATION SETUP

### Clone Repository
```bash
cd /opt
sudo git clone https://github.com/yourusername/nisg-hr-app.git
sudo chown -R $USER:$USER nisg-hr-app
cd nisg-hr-app
```

### Install Dependencies
```bash
cd Backend
npm install

# Install production dependencies only
npm ci --only=production
```

### Configure Environment
```bash
# Copy environment template
cp .env.example .env

# Edit .env with production values
nano .env
```

**Critical .env settings for production:**
```env
NODE_ENV=production
PORT=5000
MONGO_URI=mongodb://localhost:27017/nisg-hr-production
JWT_SECRET=<generate-strong-secret>
MAX_FILE_SIZE=5242880
UPLOAD_DIR=/var/data/nisg-hr-uploads
FRONTEND_URL=https://saral.nisg.org
CORS_ORIGINS=https://saral.nisg.org,https://www.saral.nisg.org
HSTS_MAX_AGE=31536000
```

### Create Upload Directory with Proper Permissions
```bash
# Create uploads directory
sudo mkdir -p /var/data/nisg-hr-uploads
sudo mkdir -p /var/data/nisg-hr-uploads/{resume,profile,work_order,offer_letter,project_document,onboarding}

# Set permissions (www-data for Nginx, app user for Node)
sudo chown -R app-user:app-user /var/data/nisg-hr-uploads
sudo chmod -R 755 /var/data/nisg-hr-uploads

# Create logs directory
sudo mkdir -p /var/log/nisg-hr
sudo chown -R app-user:app-user /var/log/nisg-hr
```

---

## 3. PM2 CONFIGURATION

### Create PM2 Ecosystem File
```bash
cd /opt/nisg-hr-app/Backend
cat > ecosystem.config.js << 'EOF'
module.exports = {
  apps: [
    {
      name: "nisg-hr-backend",
      script: "./server.js",
      instances: "max", // Use all available CPU cores
      exec_mode: "cluster",
      env: {
        NODE_ENV: "production"
      },
      error_file: "/var/log/nisg-hr/error.log",
      out_file: "/var/log/nisg-hr/out.log",
      log_file: "/var/log/nisg-hr/combined.log",
      time_format: "YYYY-MM-DD HH:mm:ss Z",
      max_memory_restart: "1G",
      min_uptime: "10s",
      max_restarts: 10,
      autorestart: true,
      watch: false,
      ignore_watch: ["node_modules", "uploads"],
      merge_logs: true,
      max_old_space_size: 512
    }
  ]
};
EOF
```

### Start Application with PM2
```bash
# Start the application
pm2 start ecosystem.config.js

# Generate startup script
pm2 startup
# Copy and run the generated command

# Save PM2 configuration
pm2 save

# Monitor processes
pm2 monit

# View logs
pm2 logs nisg-hr-backend
```

---

## 4. NGINX CONFIGURATION

### Create Nginx Configuration
```bash
sudo nano /etc/nginx/sites-available/saral.nisg.org
```

**Nginx Configuration with Security Headers:**
```nginx
# Upstream backend
upstream nisg_backend {
    least_conn;
    server 127.0.0.1:5000 max_fails=3 fail_timeout=30s;
    keepalive 64;
}

# HTTP to HTTPS redirect
server {
    listen 80;
    server_name saral.nisg.org www.saral.nisg.org;
    
    location /.well-known/acme-challenge {
        root /var/www/certbot;
    }
    
    location / {
        return 301 https://$server_name$request_uri;
    }
}

# HTTPS server
server {
    listen 443 ssl http2;
    server_name saral.nisg.org www.saral.nisg.org;
    
    # SSL certificates
    ssl_certificate /etc/letsencrypt/live/saral.nisg.org/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/saral.nisg.org/privkey.pem;
    
    # SSL security settings
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers 'ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256:ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-RSA-AES256-GCM-SHA384';
    ssl_prefer_server_ciphers on;
    ssl_session_cache shared:SSL:10m;
    ssl_session_timeout 10m;
    ssl_session_tickets off;
    ssl_stapling on;
    ssl_stapling_verify on;
    
    # Security headers
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains; preload" always;
    add_header X-Frame-Options "DENY" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-XSS-Protection "1; mode=block" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Permissions-Policy "geolocation=(), microphone=(), camera=()" always;
    add_header Content-Security-Policy "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:" always;
    
    # Gzip compression
    gzip on;
    gzip_vary on;
    gzip_min_length 1000;
    gzip_types text/plain text/css text/javascript application/json application/javascript;
    
    # Buffer sizes
    client_max_body_size 5M;
    
    # Logging
    access_log /var/log/nginx/saral_access.log combined buffer=32k flush=5s;
    error_log /var/log/nginx/saral_error.log warn;
    
    # Frontend static files
    location ~* ^/(?!api) {
        root /opt/nisg-hr-app/frontend;
        try_files $uri $uri/ /index.html;
        expires 1h;
        add_header Cache-Control "public, immutable";
    }
    
    # API backend
    location /api/ {
        proxy_pass http://nisg_backend;
        proxy_http_version 1.1;
        
        # Headers
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Connection "";
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        
        # Timeouts
        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
        
        # Buffering
        proxy_buffering on;
        proxy_buffer_size 4k;
        proxy_buffers 8 4k;
    }
    
    # File downloads (protected by app)
    location /uploads/ {
        internal;
        alias /var/data/nisg-hr-uploads/;
        
        # Never cache
        add_header Cache-Control "no-cache, no-store, must-revalidate";
        add_header Pragma "no-cache";
        add_header Expires "0";
        
        # Security
        add_header X-Content-Type-Options "nosniff" always;
        add_header Content-Security-Policy "default-src 'none'" always;
    }
}
```

### Enable Nginx Site
```bash
sudo ln -s /etc/nginx/sites-available/saral.nisg.org /etc/nginx/sites-enabled/

# Test Nginx configuration
sudo nginx -t

# Reload Nginx
sudo systemctl restart nginx
```

---

## 5. SSL CERTIFICATE SETUP

### Generate Let's Encrypt Certificate
```bash
sudo certbot certonly --nginx --email admin@nisg.org -d saral.nisg.org -d www.saral.nisg.org

# Auto-renewal should be configured
sudo certbot renew --dry-run
```

---

## 6. FILE UPLOAD OPTIMIZATION

### Nginx Upload Handling
The file upload endpoint is rate-limited at the Nginx level:

```nginx
# In Nginx upstream config
limit_req_zone $binary_remote_addr zone=api_limit:10m rate=5r/s;
limit_req_zone $binary_remote_addr zone=upload_limit:10m rate=2r/s;

location /api/files/upload {
    limit_req zone=upload_limit burst=3;
    proxy_pass http://nisg_backend;
}
```

### Application-level Upload Handling
- **Multer configuration** stores files in `/var/data/nisg-hr-uploads/[category]/`
- **File naming**: `UUID_TIMESTAMP.extension` (prevents collisions)
- **MIME type validation**: Checked both by file extension and content
- **File hash calculation**: SHA256 for integrity verification
- **Metadata storage**: All uploads logged in MongoDB

---

## 7. MONITORING & MAINTENANCE

### Monitor Application
```bash
# Check PM2 status
pm2 status

# View real-time logs
pm2 logs

# CPU and memory usage
pm2 monit
```

### Database Maintenance
```bash
# Backup MongoDB
mongodump --uri "mongodb://localhost:27017/nisg-hr-production" --out /var/backups/mongo

# Restore MongoDB
mongorestore --uri "mongodb://localhost:27017/nisg-hr-production" /var/backups/mongo/nisg-hr-production

# Create database indexes (run once)
mongo nisg-hr-production --eval "
  db.fileUploads.createIndex({ uploadedBy: 1, createdAt: -1 });
  db.fileUploads.createIndex({ category: 1, status: 1 });
  db.fileUploads.createIndex({ relatedEntityId: 1, relatedEntityType: 1 });
  db.fileUploads.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
"
```

### Cron Jobs for Maintenance
```bash
# Add to crontab (crontab -e)

# Backup MongoDB daily at 2 AM
0 2 * * * /usr/local/bin/backup-mongo.sh

# Clean old logs weekly
0 3 * * 0 find /var/log/nisg-hr -name "*.log" -mtime +30 -delete

# Cleanup expired files (run in app)
0 4 * * * pm2 trigger nisg-hr-backend cleanup-expired-files
```

### Backup Script
```bash
cat > /usr/local/bin/backup-mongo.sh << 'EOF'
#!/bin/bash
DATE=$(date +%Y%m%d_%H%M%S)
BACKUP_DIR="/var/backups/mongo/$DATE"
mkdir -p "$BACKUP_DIR"
mongodump --uri "mongodb://localhost:27017/nisg-hr-production" --out "$BACKUP_DIR"
# Keep only last 30 days
find /var/backups/mongo -type d -mtime +30 -exec rm -rf {} \;
EOF

chmod +x /usr/local/bin/backup-mongo.sh
```

---

## 8. SECURITY HARDENING

### UFW Firewall Rules
```bash
sudo ufw enable
sudo ufw allow 22/tcp      # SSH
sudo ufw allow 80/tcp      # HTTP
sudo ufw allow 443/tcp     # HTTPS
sudo ufw status
```

### SSH Hardening (Optional)
```bash
sudo nano /etc/ssh/sshd_config

# Changes to make:
PermitRootLogin no
PasswordAuthentication no
PubkeyAuthentication yes
X11Forwarding no
PrintMotd no
```

### File Permissions
```bash
# Restrict uploads directory
sudo chmod 750 /var/data/nisg-hr-uploads
sudo chmod 750 /var/data/nisg-hr-uploads/*

# Restrict logs
sudo chmod 700 /var/log/nisg-hr
```

---

## 9. PERFORMANCE OPTIMIZATION

### Node.js Performance
```bash
# In PM2 ecosystem.config.js
max_old_space_size: 512  # Set based on available RAM
instances: "max"         # Use all CPU cores
exec_mode: "cluster"     # Use cluster mode for load balancing
```

### MongoDB Performance
```bash
# Create indexes
mongosh nisg-hr-production
db.fileUploads.createIndex({ uploadedBy: 1, createdAt: -1 })
db.fileUploads.createIndex({ category: 1, status: 1 })
db.fileUploads.createIndex({ status: 1 })
```

---

## 10. TROUBLESHOOTING

### Check Application Logs
```bash
pm2 logs nisg-hr-backend
tail -f /var/log/nisg-hr/error.log
```

### Check Nginx Logs
```bash
tail -f /var/log/nginx/saral_error.log
tail -f /var/log/nginx/saral_access.log
```

### Check File Permissions
```bash
ls -la /var/data/nisg-hr-uploads/
ps aux | grep node
```

### Restart Services
```bash
# Restart backend
pm2 restart nisg-hr-backend

# Restart Nginx
sudo systemctl restart nginx

# Restart MongoDB
sudo systemctl restart mongod
```

### Test Upload Endpoint
```bash
curl -X POST http://localhost:5000/api/files/upload \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -F "file=@test.pdf" \
  -F "category=resume"
```

---

## 11. MONITORING COMMANDS

```bash
# Free disk space
df -h

# Check MongoDB status
mongosh --eval "db.adminCommand('ping')"

# Check Node.js memory
pm2 info nisg-hr-backend

# Nginx status
sudo systemctl status nginx

# System resources
htop
```

---

## 12. AUTO-RENEWAL SSL CERTIFICATE

```bash
# Test renewal
sudo certbot renew --dry-run

# Renewal is automatic via systemd timer
sudo systemctl status certbot.timer
```

---

## 13. UPDATING APPLICATION

```bash
# Pull latest code
cd /opt/nisg-hr-app
git pull origin main

# Install dependencies
cd Backend
npm ci --only=production

# Restart application
pm2 restart all

# Verify
pm2 status
```

---

## Summary

✅ Secure file upload system with JWT authentication  
✅ Multer configuration with file validation  
✅ MongoDB metadata storage with file hashing  
✅ Role-based access control (HR/Admin only)  
✅ Rate limiting at both Nginx and app level  
✅ Security headers (Helmet, CORS, CSP)  
✅ SSL/TLS encryption with Let's Encrypt  
✅ PM2 process management with clustering  
✅ Nginx reverse proxy with compression  
✅ File expiry and auto-cleanup  
✅ Comprehensive logging and monitoring  
✅ Backup and disaster recovery strategy  

For questions or issues, refer to the API documentation and logs.
