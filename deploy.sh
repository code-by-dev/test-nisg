#!/bin/bash
echo "🔄 Pulling latest changes..."
cd /var/www/html/node
git pull origin server

echo "🔄 Restarting backend..."
pm2 restart saral

echo "🔄 Reloading nginx (clears cache headers)..."
sudo systemctl reload nginx

echo "✅ Deploy complete!"
