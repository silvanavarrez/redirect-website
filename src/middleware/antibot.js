const jwt = require('jsonwebtoken');
const axios = require('axios');
const path = require('path');
const fs = require('fs');

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret';
const asnBlocklist = (() => {
  try {
    const p = path.join(__dirname, '..', 'config', 'asn_blocklist.json');
    return JSON.parse(fs.readFileSync(p, 'utf8')) || [];
  } catch (e) {
    return ['google', 'amazon', 'digitalocean', 'hetzner', 'ovh', 'linode', 'cloudflare'];
  }
})();

function isSuspiciousUA(ua) {
  if (!ua) return true;
  const low = ua.toLowerCase();
  const bad = ['curl', 'python-requests', 'httpclient', 'java/', 'wget', 'scrapy', 'go-http-client'];
  return bad.some(b => low.includes(b));
}

async function getIpInfo(ip) {
  try {
    const token = process.env.IPAPI_TOKEN;
    const url = token ? `https://ipapi.co/${ip}/json/?key=${token}` : `https://ipapi.co/${ip}/json/`;
    const res = await axios.get(url, { timeout: 2000 });
    return res.data || {};
  } catch (e) {
    return {};
  }
}

function verifyChallengeCookie(req) {
  const cookie = req.cookies && req.cookies.__antibot;
  if (!cookie) return false;
  try {
    const payload = jwt.verify(cookie, JWT_SECRET);
    if (!payload || !payload.short_id) return false;
    return payload;
  } catch (e) {
    return false;
  }
}

function verifyFingerprintCookie(req) {
  const cookie = req.cookies && req.cookies.__ab_fp;
  if (!cookie) return false;
  try {
    const payload = jwt.verify(cookie, JWT_SECRET);
    if (!payload || !payload.fp) return false;
    return payload.fp;
  } catch (e) {
    return false;
  }
}

async function runChecks(req, link) {
  const ua = req.get('user-agent') || '';
  const referer = req.get('referer') || '';
  const ip = (req.headers['x-forwarded-for'] || req.connection.remoteAddress || req.ip || '').toString();

  const suspiciousUA = isSuspiciousUA(ua);
  const missingAcceptLanguage = !req.get('accept-language');

  const ipinfo = await getIpInfo(ip.replace('::ffff:', '').split(',')[0].trim());
  const asn = ipinfo.org || ipinfo.org_name || ipinfo.asn || '';
  const country = ipinfo.country || '';

  const challengeValid = !!verifyChallengeCookie(req);
  const fingerprint = verifyFingerprintCookie(req);

  const asnMatch = asn && asnBlocklist.some(k => asn.toLowerCase().includes(k));

  // fingerprint heuristics
  let fpSuspicious = false;
  if (fingerprint) {
    try {
      if (fingerprint.webdriver) fpSuspicious = true;
      if (!fingerprint.canvasHash) fpSuspicious = true;
      if (fingerprint.mouse && (fingerprint.mouse.moveCount === 0 || (fingerprint.mouse.firstMouseTime !== null && fingerprint.mouse.firstMouseTime < 20))) fpSuspicious = true;
    } catch (e) { }
  }

  const isBot = suspiciousUA || missingAcceptLanguage || asnMatch || fpSuspicious;

  return { ua, referer, ip, asn, country, isBot, challengeValid, fingerprint };
}

function createChallengeToken(short_id) {
  const token = jwt.sign({ short_id }, JWT_SECRET, { expiresIn: '5m' });
  return token;
}

function createFingerprintToken(fingerprint) {
  const token = jwt.sign({ fp: fingerprint }, JWT_SECRET, { expiresIn: '1h' });
  return token;
}

module.exports = { runChecks, createChallengeToken, createFingerprintToken };
