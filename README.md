# Antibot Redirect (MVP)

Small Node.js + Express redirect engine with a JS challenge and simple admin UI.

Quick start (PowerShell):

```powershell
# install dependencies
npm install

# copy example env and edit values
copy .env.example .env
notepad .env

# run
npm start
```

Default admin: `admin` / password from `ADMIN_PASSWORD` in `.env` (change it immediately).

Notes:
 
Custom domains
- You can register short domains via the admin UI: `Admin -> Domains`.
- When a domain is added and marked verified, you can select it when creating a link; the dashboard will show the short URL as `https://<custom_domain>/<short_id>`.
- For API-created links, include `custom_domain` in the POST payload; the domain must be registered and verified.

Note: Storage currently uses a JSON file at `data/db.json` for the MVP. Consider migrating to SQLite/Postgres for production.
