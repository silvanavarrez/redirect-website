#!/usr/bin/env bash
set -euo pipefail

# Script to enable Nginx site and request Let's Encrypt cert for rdrct.dpdns.org
# Run as root or with sudo.

SITE_CONF="/etc/nginx/sites-available/rdrct"
SITE_LINK="/etc/nginx/sites-enabled/rdrct"

echo "Copying repo config to $SITE_CONF"
sudo mkdir -p /etc/nginx/sites-available
sudo mkdir -p /etc/nginx/sites-enabled
sudo mkdir -p /var/www/letsencrypt
sudo cp "$(pwd)/deploy/nginx/rdrct.conf" "$SITE_CONF"
sudo ln -sf "$SITE_CONF" "$SITE_LINK"

echo "Testing nginx configuration..."
sudo nginx -t

echo "Reloading nginx..."
sudo systemctl reload nginx

echo "Requesting TLS certificate with certbot (nginx plugin)..."
echo "If you prefer webroot-based verification, run certbot with --webroot -w /var/www/letsencrypt"
sudo certbot --nginx -d rdrct.dpdns.org --non-interactive --agree-tos -m admin@rdrct.dpdns.org || true

echo "Done. Verify HTTPS at: https://rdrct.dpdns.org/"
