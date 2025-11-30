# Nginx + Let's Encrypt deployment notes

Files in this folder:
- `rdrct.conf` — sample Nginx server block that proxies requests to `http://127.0.0.1:3000` and serves ACME challenges from `/var/www/letsencrypt`.
- `enable_and_certbot.sh` — helper script (requires `sudo`) to copy the config to `/etc/nginx/sites-available/`, enable it, reload Nginx, and run `certbot --nginx` to obtain certificates.

Recommended steps to enable HTTPS on the host:

1. Install nginx and certbot (Debian/Ubuntu):

```bash
sudo apt update
sudo apt install nginx certbot python3-certbot-nginx -y
```

2. Run the helper script from the project root (it uses `pwd` to locate the repo config):

```bash
cd "/home/admin/Desktop/antibot_redirect/antibot redirect"
sudo bash deploy/nginx/enable_and_certbot.sh
```

3. If certbot fails using the nginx plugin, use webroot mode:

```bash
sudo certbot certonly --webroot -w /var/www/letsencrypt -d rdrct.dpdns.org
# then create a small server block for 443 using the obtained certs, or let certbot --nginx configure it.
```

4. Verify HTTPS:

```bash
curl -I https://rdrct.dpdns.org/
```

Notes:
- The script and config assume the Node app listens on `127.0.0.1:3000`.
- Replace `admin@rdrct.dpdns.org` with a real email in the script for renewal notices.
- If you host other services, ensure `server_name` in the config matches your domain.
