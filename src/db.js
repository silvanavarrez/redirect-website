const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');

const DB_PATH = process.env.DATABASE || path.join(__dirname, '..', 'data', 'db.json');
const dir = path.dirname(DB_PATH);
if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

function readDb() {
  if (!fs.existsSync(DB_PATH)) {
    const initial = { links: [], clicks: [], admins: [], nextLinkId: 1, nextClickId: 1 };
    fs.writeFileSync(DB_PATH, JSON.stringify(initial, null, 2));
  }
  const raw = fs.readFileSync(DB_PATH, 'utf8');
  return JSON.parse(raw || '{}');
}

function writeDb(data) {
  fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2));
}

function init() {
  const db = readDb();
  if (!db.nextLinkId) db.nextLinkId = 1;
  if (!db.nextClickId) db.nextClickId = 1;
  if (!Array.isArray(db.links)) db.links = [];
  if (!Array.isArray(db.clicks)) db.clicks = [];
  if (!Array.isArray(db.admins)) db.admins = [];

  if (db.admins.length === 0) {
    const adminPass = process.env.ADMIN_PASSWORD || 'changeme';
    const hash = bcrypt.hashSync(adminPass, 10);
    db.admins.push({ id: 1, username: 'admin', password_hash: hash });
    console.log('Created default admin account: username=admin');
  }
  writeDb(db);
}

function getLinkByShortId(shortId) {
  const db = readDb();
  return db.links.find(l => l.short_id === shortId);
}

function logClick({ link_id, ip, user_agent, asn, country, passed_js, is_bot, fingerprint }) {
  const db = readDb();
  const id = db.nextClickId++;
  const rec = { id, link_id, ip, user_agent, asn, country, passed_js: passed_js ? 1 : 0, is_bot: is_bot ? 1 : 0, fingerprint: fingerprint || null, timestamp: new Date().toISOString() };
  db.clicks.push(rec);
  writeDb(db);
  return rec;
}

function getAllLinks() {
  const db = readDb();
  // return a shallow copy sorted by created_at
  return db.links.slice().sort((a,b)=> (b.created_at||'').localeCompare(a.created_at||''));
}

function createLink({ short_id, destination_url, bot_url, challenge_enabled, webhook_url, webhook_secret, custom_domain, email_destination_param, email_source_keys }) {
  const db = readDb();
  const id = db.nextLinkId++;
  const rec = { id, short_id, destination_url, bot_url, challenge_enabled: challenge_enabled ? 1 : 0, webhook_url: webhook_url || null, webhook_secret: webhook_secret || null, custom_domain: custom_domain || null, email_destination_param: email_destination_param || null, email_source_keys: email_source_keys || null, created_at: new Date().toISOString() };
  db.links.push(rec);
  writeDb(db);
  return rec;
}

// domains management
function addDomain(domain, owner='admin', verified=false) {
  const db = readDb();
  if (!Array.isArray(db.domains)) db.domains = [];
  const exists = db.domains.find(d => d.domain === domain);
  if (exists) return exists;
  const id = (db.nextDomainId || 1);
  db.nextDomainId = id + 1;
  // generate a verification token for domain ownership verification
  const token = require('crypto').randomBytes(12).toString('hex');
  const expires_at = verified ? new Date(Date.now() + 365*24*3600*1000).toISOString() : null;
  const rec = { id, domain, owner, verified: !!verified, verification_token: token, created_at: new Date().toISOString(), expires_at };
  db.domains.push(rec);
  writeDb(db);
  return rec;
}

function listDomains() {
  const db = readDb();
  return (db.domains || []).slice().sort((a,b)=> a.domain.localeCompare(b.domain));
}

function getDomainByName(domain) {
  const db = readDb();
  return (db.domains || []).find(d => d.domain === domain);
}

function verifyDomain(domain) {
  const db = readDb();
  if (!Array.isArray(db.domains)) db.domains = [];
  const idx = db.domains.findIndex(d => d.domain === domain);
  if (idx === -1) return null;
  db.domains[idx].verified = true;
  // set default TTL 365 days
  db.domains[idx].expires_at = new Date(Date.now() + 365*24*3600*1000).toISOString();
  writeDb(db);
  return db.domains[idx];
}

function renewDomain(domain, days=365) {
  const db = readDb();
  if (!Array.isArray(db.domains)) db.domains = [];
  const idx = db.domains.findIndex(d => d.domain === domain);
  if (idx === -1) return null;
  const current = db.domains[idx].expires_at ? new Date(db.domains[idx].expires_at) : new Date();
  const next = new Date(Math.max(Date.now(), current.getTime()) + days*24*3600*1000);
  db.domains[idx].expires_at = next.toISOString();
  writeDb(db);
  return db.domains[idx];
}

function updateDomain(domain, patch) {
  const db = readDb();
  if (!Array.isArray(db.domains)) db.domains = [];
  const idx = db.domains.findIndex(d => d.domain === domain);
  if (idx === -1) return null;
  db.domains[idx] = Object.assign({}, db.domains[idx], patch);
  writeDb(db);
  return db.domains[idx];
}

// user management
function createUser({ username, password_hash, is_premium }) {
  const db = readDb();
  if (!Array.isArray(db.users)) db.users = [];
  if (db.users.find(u => u.username === username)) throw new Error('user exists');
  const id = db.nextUserId || 1;
  db.nextUserId = id + 1;
  const rec = { id, username, password_hash, is_premium: !!is_premium, created_at: new Date().toISOString() };
  db.users.push(rec);
  writeDb(db);
  return rec;
}

function getUserByUsername(username) {
  const db = readDb();
  if (!Array.isArray(db.users)) db.users = [];
  return db.users.find(u => u.username === username);
}

function getUserById(id) {
  const db = readDb();
  if (!Array.isArray(db.users)) db.users = [];
  return db.users.find(u => String(u.id) === String(id));
}

function listUsers() {
  const db = readDb();
  if (!Array.isArray(db.users)) db.users = [];
  return db.users.slice();
}

function setUserPremium(username, flag) {
  const db = readDb();
  if (!Array.isArray(db.users)) db.users = [];
  const u = db.users.find(x=>x.username===username);
  if (!u) return null;
  u.is_premium = !!flag;
  writeDb(db);
  return u;
}

function getAllClicks() {
  const db = readDb();
  return db.clicks.slice().sort((a,b)=> (b.timestamp||'').localeCompare(a.timestamp||''));
}

function getClicksForLink(link_id) {
  const db = readDb();
  return db.clicks.filter(c => String(c.link_id) === String(link_id));
}

// webhook delivery records
function addDelivery({ link_id, webhook_url, webhook_secret, payload }) {
  const db = readDb();
  const id = (db.nextDeliveryId || 1);
  db.nextDeliveryId = id + 1;
  const rec = { id, link_id, webhook_url, webhook_secret: webhook_secret || null, payload, status: 'pending', attempts: 0, last_error: null, last_response: null, created_at: new Date().toISOString(), last_attempt_at: null };
  if (!Array.isArray(db.deliveries)) db.deliveries = [];
  db.deliveries.push(rec);
  writeDb(db);
  return rec;
}

function updateDelivery(id, patch) {
  const db = readDb();
  if (!Array.isArray(db.deliveries)) db.deliveries = [];
  const idx = db.deliveries.findIndex(d => String(d.id) === String(id));
  if (idx === -1) return null;
  db.deliveries[idx] = Object.assign({}, db.deliveries[idx], patch);
  writeDb(db);
  return db.deliveries[idx];
}

function getPendingDeliveries() {
  const db = readDb();
  if (!Array.isArray(db.deliveries)) db.deliveries = [];
  return db.deliveries.filter(d => (d.status === 'pending' || d.status === 'failed') && (d.attempts || 0) < 5);
}

function deleteLink(id) {
  const db = readDb();
  const idx = db.links.findIndex(l => String(l.id) === String(id));
  if (idx !== -1) {
    db.links.splice(idx, 1);
    writeDb(db);
    return true;
  }
  return false;
}

function getAdminByUsername(username) {
  const db = readDb();
  return db.admins.find(a => a.username === username);
}

function deleteDomain(domain) {
  const db = readDb();
  if (!Array.isArray(db.domains)) db.domains = [];
  const idx = db.domains.findIndex(d => d.domain === domain);
  if (idx === -1) return false;
  db.domains.splice(idx, 1);
  writeDb(db);
  return true;
}

function addAudit(entry) {
  const db = readDb();
  if (!Array.isArray(db.audit)) db.audit = [];
  const id = db.nextAuditId || 1;
  db.nextAuditId = id + 1;
  const rec = Object.assign({ id, timestamp: new Date().toISOString() }, entry);
  db.audit.push(rec);
  writeDb(db);
  return rec;
}

module.exports = { init, getLinkByShortId, logClick, getAllLinks, createLink, deleteLink, getAdminByUsername, addDelivery, updateDelivery, getPendingDeliveries, getAllClicks, getClicksForLink, addDomain, listDomains, getDomainByName, verifyDomain, renewDomain, updateDomain, deleteDomain, addAudit, createUser, getUserByUsername, getUserById, listUsers, setUserPremium };
