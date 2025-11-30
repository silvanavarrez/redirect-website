require('dotenv').config();
const express = require('express');
const path = require('path');
const cookieParser = require('cookie-parser');
const session = require('express-session');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

const { init } = require('./db');
const redirectRoutes = require('./routes/redirect');
const adminRoutes = require('./routes/admin');

init();

const app = express();
// If the app is behind a reverse proxy (nginx), trust only the loopback interface
// This avoids allowing arbitrary X-Forwarded-For headers from external clients.
app.set('trust proxy', 'loopback');
app.use(helmet());
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(cookieParser());
app.use(session({ secret: process.env.SESSION_SECRET || 'dev', resave: false, saveUninitialized: true }));

app.set('views', path.join(__dirname, '..', 'views'));
app.set('view engine', 'ejs');

// serve favicon at /favicon.ico (some browsers request this path)
app.get('/favicon.ico', (req, res) => {
	return res.sendFile(path.join(__dirname, '..', 'public', 'logo.svg'), { headers: { 'Content-Type': 'image/svg+xml' } });
});

app.use(express.static(path.join(__dirname, '..', 'public')));

const limiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 200 });
app.use(limiter);

app.use('/', redirectRoutes);
app.use('/', adminRoutes);

app.get('/', (req, res) => res.send('antibot-redirect: running'));

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`Server listening on port ${port}`));

// webhook retry worker - runs every 30 seconds
const dbModule = require('./db');
const crypto = require('crypto');
const axios = require('axios');
setInterval(async () => {
	try {
		const pend = dbModule.getPendingDeliveries();
		for (const d of pend) {
			try {
				const secret = d.webhook_secret || process.env.WEBHOOK_SECRET || null;
				const sig = secret ? crypto.createHmac('sha256', secret).update(JSON.stringify(d.payload)).digest('hex') : null;
				const headers = {};
				if (sig) headers['x-hook-signature'] = `sha256=${sig}`;
				const resp = await axios.post(d.webhook_url, d.payload, { headers, timeout: 5000 });
				dbModule.updateDelivery(d.id, { status: 'delivered', attempts: (d.attempts||0)+1, last_response: resp.status, last_attempt_at: new Date().toISOString() });
			} catch (err) {
				dbModule.updateDelivery(d.id, { status: 'failed', attempts: (d.attempts||0)+1, last_error: (err && err.message) || String(err), last_attempt_at: new Date().toISOString() });
			}
		}
	} catch (e) {
		// ignore
	}
}, 30 * 1000);

// domain verification worker - runs every 5 minutes
const dns = require('dns').promises;
setInterval(async () => {
	try {
		const domains = dbModule.listDomains();
		for (const d of domains) {
			if (d.verified) continue;
			// don't hammer - skip if attempted recently
			if (d.last_verification_attempt) {
				const last = new Date(d.last_verification_attempt).getTime();
				if (Date.now() - last < 5*60*1000) continue;
			}
			let ok = false;
			try {
				const url = `https://${d.domain}/.well-known/antibot-verify-${d.verification_token}.txt`;
				const resp = await axios.get(url, { timeout: 5000 });
				if (resp && resp.data && String(resp.data).includes(d.verification_token)) ok = true;
			} catch (e) {
				// ignore http failure
			}
			if (!ok) {
				try {
					const txts = await dns.resolveTxt(d.domain);
					for (const r of txts) {
						const joined = Array.isArray(r) ? r.join('') : String(r);
						if (joined.includes(d.verification_token)) { ok = true; break; }
					}
				} catch (e) {
					// ignore dns failure
				}
			}
			// try CNAME-based verification
			if (!ok) {
				try {
					const cnames = await dns.resolveCname(d.domain);
					for (const t of cnames) {
						if (String(t).includes(d.verification_token)) { ok = true; break; }
					}
				} catch (e) {
					// ignore cname failure
				}
			}
			if (ok) {
				dbModule.verifyDomain(d.domain);
				console.log('Verified domain', d.domain);
			} else {
				dbModule.updateDomain(d.domain, { last_verification_attempt: new Date().toISOString() });
			}
		}
	} catch (e) {
		// ignore worker errors
	}
}, 5 * 60 * 1000);
