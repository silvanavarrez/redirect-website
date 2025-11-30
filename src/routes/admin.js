const express = require('express');
const router = express.Router();
const db = require('../db');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const os = require('os');

function currentUser(req) {
  if (req.session && req.session.user) return db.getUserById(req.session.user.id) || { username: req.session.user.username };
  return null;
}

function getServerIp(req) {
  // Try to get from environment first
  if (process.env.SERVER_IP) return process.env.SERVER_IP;
  
  // Try to get from request headers (for reverse proxy)
  if (req.get('x-forwarded-for')) return req.get('x-forwarded-for').split(',')[0].trim();
  
  // Try to get from host header (for direct access)
  const host = req.get('host');
  if (host && host.includes(':')) {
    const ipPart = host.split(':')[0];
    if (ipPart !== 'localhost' && ipPart !== '127.0.0.1') return ipPart;
  }
  
  // Try to get local network IP
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  
  // Fallback
  return 'localhost:3000';
}

function ensureAuth(req, res, next) {
  if (req.session && req.session.user) return next();
  return res.redirect('/admin/login');
}

router.get('/admin/login', (req, res) => {
  res.render('login', { error: null });
});

router.post('/admin/login', (req, res) => {
  const { username, password } = req.body;
  const admin = db.getAdminByUsername(username);
  if (!admin) return res.render('login', { error: 'Invalid credentials' });
  const ok = bcrypt.compareSync(password, admin.password_hash);
  if (!ok) return res.render('login', { error: 'Invalid credentials' });
  req.session.user = { id: admin.id, username: admin.username };
  res.redirect('/admin');
});

router.get('/admin/logout', (req, res) => {
  req.session = null;
  res.redirect('/admin/login');
});

router.get('/admin', ensureAuth, (req, res) => {
  const links = db.getAllLinks();
  const domains = db.listDomains();
  const host = req.get('host');
  res.render('dashboard', { links, domains, host });
});

// API for creating links (protected by API key)
router.post('/api/links', (req, res) => {
  const key = req.get('x-api-key') || req.get('X-API-KEY');
  if (!process.env.API_KEY || key !== process.env.API_KEY) return res.status(401).json({ error: 'unauthorized' });
  const { short_id, destination_url, bot_url, challenge_enabled, webhook_url } = req.body;
  try {
    // generate webhook secret for this link
    const secret = require('crypto').randomBytes(16).toString('hex');
    const custom_domain = req.body.custom_domain || null;
    if (custom_domain) {
      const d = db.getDomainByName(custom_domain);
      if (!d || !d.verified) return res.status(400).json({ error: 'custom_domain not registered or not verified' });
    }
    const link = db.createLink({ short_id, destination_url, bot_url, challenge_enabled: !!challenge_enabled, webhook_url: webhook_url || null, webhook_secret: secret, custom_domain });
    res.json({ ok: true, link, webhook_secret: secret });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

router.get('/admin/links/new', ensureAuth, (req, res) => {
  const domains = db.listDomains().filter(d => d.verified);
  res.render('create', { domains });
});

router.get('/admin/domains', ensureAuth, (req, res) => {
  const domains = db.listDomains();
  const msg = req.session && req.session.msg;
  const msg_type = req.session && req.session.msg_type;
  const serverIp = getServerIp(req);
  if (req.session) { req.session.msg = null; req.session.msg_type = null; }
  res.render('domains', { domains, msg, msg_type, serverIp });
});

router.get('/admin/domains/:domain', ensureAuth, (req, res) => {
  const domain = decodeURIComponent(req.params.domain);
  const d = db.getDomainByName(domain);
  if (!d) return res.status(404).send('domain not found');
  // form an example CNAME target for convenience
  const cnameBase = process.env.CNAME_VERIFY_BASE || 'verify.example.com';
  const cname_example = `antibot-${d.verification_token}.${cnameBase}`;
  const msg = req.session && req.session.msg;
  const msg_type = req.session && req.session.msg_type;
  const user = currentUser(req);
  const users = db.listUsers();
  const serverIp = getServerIp(req);
  if (req.session) { req.session.msg = null; req.session.msg_type = null; }
  res.render('domain_detail', { domain: d, msg, msg_type, cname_example, user, users, serverIp });
});

router.post('/admin/domains', ensureAuth, (req, res) => {
  const { domain, owner, verified } = req.body;
  const user = currentUser(req);
  // only admin or premium users may register domains
  if (!user || (!(user.is_premium || user.username === 'admin'))) return res.status(403).send('only admin or premium users may register domains');
  db.addDomain(domain, owner || user.username || 'admin', !!verified);
  req.session.msg = 'Domain added';
  req.session.msg_type = 'success';
  res.redirect('/admin/domains');
});

router.post('/admin/domains/:domain/delete', ensureAuth, (req, res) => {
  const domain = req.params.domain;
  const d = db.getDomainByName(domain);
  if (!d) return res.status(404).send('domain not found');
  const user = currentUser(req);
  if (!user) return res.status(403).send('forbidden');
  // only admin or owner can delete
  if (!(user.username === 'admin' || user.username === d.owner)) return res.status(403).send('only admin or domain owner may delete');
  db.deleteDomain(domain);
  req.session.msg = 'Domain deleted';
  req.session.msg_type = 'success';
  try { db.addAudit({ action: 'domain_deleted', domain, user: (req.session&&req.session.user&&req.session.user.username) || 'unknown' }); } catch(e) {}
  res.redirect('/admin/domains');
});

// transfer ownership
router.post('/admin/domains/:domain/transfer', ensureAuth, (req, res) => {
  const domain = req.params.domain;
  const newOwner = req.body.new_owner;
  if (!newOwner) return res.status(400).send('missing new owner');
  const d = db.getDomainByName(domain);
  if (!d) return res.status(404).send('domain not found');
  const user = currentUser(req);
  if (!user) return res.status(403).send('forbidden');
  // only admin or current owner may transfer
  if (!(user.username === 'admin' || user.username === d.owner)) return res.status(403).send('only admin or domain owner may transfer');
  db.updateDomain(domain, { owner: newOwner });
  req.session.msg = `Ownership transferred to ${newOwner}`;
  req.session.msg_type = 'success';
  try { db.addAudit({ action: 'domain_transfer', domain, user: (req.session&&req.session.user&&req.session.user.username) || 'unknown', new_owner: newOwner }); } catch(e) {}
  res.redirect(`/admin/domains/${encodeURIComponent(domain)}`);
});

// manual verify action - tries HTTP token and TXT DNS check
router.post('/admin/domains/:domain/verify', ensureAuth, async (req, res) => {
  const domain = req.params.domain;
  const d = db.getDomainByName(domain);
  if (!d) return res.status(404).send('domain not found');
  // attempt verification
  const axios = require('axios');
  const dns = require('dns').promises;
  let ok = false;
  try {
    // try HTTP token file
    const url = `https://${domain}/.well-known/antibot-verify-${d.verification_token}.txt`;
    const resp = await axios.get(url, { timeout: 5000 });
    if (resp && resp.data && String(resp.data).includes(d.verification_token)) ok = true;
  } catch (e) {
    // ignore http failure
  }
  if (!ok) {
    try {
      const txts = await dns.resolveTxt(domain);
      for (const r of txts) {
        const joined = Array.isArray(r) ? r.join('') : String(r);
        if (joined.includes(d.verification_token)) { ok = true; break; }
      }
    } catch (e) {
      // ignore dns txt failure
    }
  }
  // try CNAME-based verification: check if any CNAME target contains the token
  if (!ok) {
    try {
      const cnames = await dns.resolveCname(domain);
      for (const t of cnames) {
        if (String(t).includes(d.verification_token)) { ok = true; break; }
      }
    } catch (e) {
      // ignore cname failure
    }
  }
  if (ok) {
    db.verifyDomain(domain);
    req.session.msg = 'Domain verified';
    req.session.msg_type = 'success';
  } else {
    db.updateDomain(domain, { last_verification_attempt: new Date().toISOString() });
    req.session.msg = 'Verification failed; try again later';
    req.session.msg_type = 'error';
  }
  // audit
  try { db.addAudit({ action: 'verify_attempt', domain, user: (req.session&&req.session.user&&req.session.user.username) || 'unknown', success: ok }); } catch(e) {}
  res.redirect(`/admin/domains/${encodeURIComponent(domain)}`);
});

// check-only route: run DNS/TXT/CNAME checks but do NOT mark verified
router.post('/admin/domains/:domain/check', ensureAuth, async (req, res) => {
  const domain = req.params.domain;
  const d = db.getDomainByName(domain);
  if (!d) return res.status(404).send('domain not found');
  const axios = require('axios');
  const dns = require('dns').promises;
  let ok = false;
  try {
    const url = `https://${domain}/.well-known/antibot-verify-${d.verification_token}.txt`;
    const resp = await axios.get(url, { timeout: 5000 });
    if (resp && resp.data && String(resp.data).includes(d.verification_token)) ok = true;
  } catch (e) {}
  if (!ok) {
    try {
      const txts = await dns.resolveTxt(domain);
      for (const r of txts) {
        const joined = Array.isArray(r) ? r.join('') : String(r);
        if (joined.includes(d.verification_token)) { ok = true; break; }
      }
    } catch (e) {}
  }
  if (!ok) {
    try {
      const cnames = await dns.resolveCname(domain);
      for (const t of cnames) {
        if (String(t).includes(d.verification_token)) { ok = true; break; }
      }
    } catch (e) {}
  }
  db.updateDomain(domain, { last_verification_attempt: new Date().toISOString() });
  try { db.addAudit({ action: 'domain_check', domain, user: (req.session&&req.session.user&&req.session.user.username) || 'unknown', found: ok }); } catch(e) {}
  if (ok) {
    req.session.msg = 'Token visible via HTTP/DNS/CNAME (not yet marked verified). You can now press Verify.';
    req.session.msg_type = 'success';
  } else {
    req.session.msg = 'Token not found yet. Wait for DNS propagation or ensure the file is correctly hosted.';
    req.session.msg_type = 'error';
  }
  res.redirect(`/admin/domains/${encodeURIComponent(domain)}`);
});

// JSON check endpoint for AJAX: runs checks but does not mark verified
router.post('/admin/domains/:domain/check.json', ensureAuth, async (req, res) => {
  const domain = req.params.domain;
  const d = db.getDomainByName(domain);
  if (!d) return res.status(404).json({ error: 'domain not found' });
  const axios = require('axios');
  const dns = require('dns').promises;
  let ok = false;
  try {
    const url = `https://${domain}/.well-known/antibot-verify-${d.verification_token}.txt`;
    const resp = await axios.get(url, { timeout: 5000 });
    if (resp && resp.data && String(resp.data).includes(d.verification_token)) ok = true;
  } catch (e) {}
  if (!ok) {
    try {
      const txts = await dns.resolveTxt(domain);
      for (const r of txts) {
        const joined = Array.isArray(r) ? r.join('') : String(r);
        if (joined.includes(d.verification_token)) { ok = true; break; }
      }
    } catch (e) {}
  }
  if (!ok) {
    try {
      const cnames = await dns.resolveCname(domain);
      for (const t of cnames) {
        if (String(t).includes(d.verification_token)) { ok = true; break; }
      }
    } catch (e) {}
  }
  db.updateDomain(domain, { last_verification_attempt: new Date().toISOString() });
  try { db.addAudit({ action: 'domain_check_json', domain, user: (req.session&&req.session.user&&req.session.user.username) || 'unknown', found: ok }); } catch(e) {}
  return res.json({ ok, last_attempt: db.getDomainByName(domain).last_verification_attempt });
});

router.post('/admin/links', ensureAuth, (req, res) => {
  const { short_id, destination_url, bot_url, challenge_enabled, webhook_url, webhook_secret, custom_domain, email_destination_param, email_source_keys } = req.body;
  try {
    // if custom_domain provided, ensure domain exists and is verified
    if (custom_domain) {
      const d = db.getDomainByName(custom_domain);
      if (!d || !d.verified) return res.status(400).send('Custom domain is not registered or not verified');
    }
    db.createLink({ short_id, destination_url, bot_url, challenge_enabled: !!challenge_enabled, webhook_url: webhook_url || null, webhook_secret: webhook_secret || null, custom_domain: custom_domain || null, email_destination_param: email_destination_param || null, email_source_keys: email_source_keys || null });
    res.redirect('/admin');
  } catch (e) {
    res.status(500).send('Error creating link: ' + e.message);
  }
});

router.get('/admin/analytics', ensureAuth, (req, res) => {
  const links = db.getAllLinks();
  const clicks = db.getAllClicks();
  // aggregate counts per link
  const stats = links.map(l => {
    const c = clicks.filter(x => String(x.link_id) === String(l.id));
    const blocked = c.filter(x => x.is_bot).length;
    const passed = c.length - blocked;
    return { link: l, total: c.length, passed, blocked };
  });
  res.render('analytics', { stats });
});

router.get('/admin/analytics/link/:id', ensureAuth, (req, res) => {
  const id = req.params.id;
  const from = req.query.from; // ISO date
  const to = req.query.to;     // ISO date
  let clicks = db.getClicksForLink(id);
  if (from) clicks = clicks.filter(c => c.timestamp >= from);
  if (to) clicks = clicks.filter(c => c.timestamp <= to);

  // aggregate by country and browser (very simple UA parsing)
  const byCountry = {};
  const byBrowser = {};
  clicks.forEach(c => {
    const country = c.country || 'N/A';
    byCountry[country] = (byCountry[country] || 0) + 1;
    const ua = (c.user_agent||'').toLowerCase();
    let b = 'Other';
    if (ua.includes('chrome') && !ua.includes('edg')) b = 'Chrome';
    else if (ua.includes('firefox')) b = 'Firefox';
    else if (ua.includes('safari') && !ua.includes('chrome')) b = 'Safari';
    else if (ua.includes('edge') || ua.includes('edg')) b = 'Edge';
    byBrowser[b] = (byBrowser[b] || 0) + 1;
  });

  res.render('link_detail', { link: db.getAllLinks().find(l=>String(l.id)===String(id)), clicks, byCountry, byBrowser, from, to });
});

router.get('/admin/analytics/export', ensureAuth, (req, res) => {
  const clicks = db.getAllClicks();
  const rows = clicks.map(c => `${c.id},${c.link_id},"${(c.ip||'')}","${(c.user_agent||'').replace(/"/g,'""')}",${c.asn||''},${c.country||''},${c.passed_js},${c.is_bot},"${c.timestamp}","${JSON.stringify(c.fingerprint||{})}"`);
  const header = 'id,link_id,ip,user_agent,asn,country,passed_js,is_bot,timestamp,fingerprint';
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="clicks.csv"');
  res.send([header].concat(rows).join('\n'));
});

router.post('/admin/links/:id/delete', ensureAuth, (req, res) => {
  const id = req.params.id;
  db.deleteLink(id);
  res.redirect('/admin');
});

// View a single link's details (clicks/stats) from the admin UI
router.get('/admin/links/:id', ensureAuth, (req, res) => {
  const id = req.params.id;
  const from = req.query.from; // ISO date
  const to = req.query.to;     // ISO date
  let clicks = db.getClicksForLink(id);
  if (from) clicks = clicks.filter(c => c.timestamp >= from);
  if (to) clicks = clicks.filter(c => c.timestamp <= to);

  // aggregate by country and browser (same logic as analytics)
  const byCountry = {};
  const byBrowser = {};
  clicks.forEach(c => {
    const country = c.country || 'N/A';
    byCountry[country] = (byCountry[country] || 0) + 1;
    const ua = (c.user_agent||'').toLowerCase();
    let b = 'Other';
    if (ua.includes('chrome') && !ua.includes('edg')) b = 'Chrome';
    else if (ua.includes('firefox')) b = 'Firefox';
    else if (ua.includes('safari') && !ua.includes('chrome')) b = 'Safari';
    else if (ua.includes('edge') || ua.includes('edg')) b = 'Edge';
    byBrowser[b] = (byBrowser[b] || 0) + 1;
  });

  const link = db.getAllLinks().find(l => String(l.id) === String(id));
  if (!link) return res.status(404).send('link not found');
  res.render('link_detail', { link, clicks, byCountry, byBrowser, from, to });
});

module.exports = router;
