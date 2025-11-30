const express = require('express');
const router = express.Router();
const db = require('../db');
const { runChecks, createChallengeToken, createFingerprintToken } = require('../middleware/antibot');
const axios = require('axios');

// shared redirect processing for a found link
async function processRedirect(link, req, res) {
  const checks = await runChecks(req, link);

  const click = db.logClick({ link_id: link.id, ip: checks.ip, user_agent: checks.ua, asn: checks.asn, country: checks.country, passed_js: checks.challengeValid ? 1 : 0, is_bot: checks.isBot ? 1 : 0, fingerprint: checks.fingerprint || null });

  if (link.webhook_url) {
    const payload = { event: 'click', click, link: { id: link.id, short_id: link.short_id, destination_url: link.destination_url } };
    const delivery = db.addDelivery({ link_id: link.id, webhook_url: link.webhook_url, webhook_secret: link.webhook_secret || process.env.WEBHOOK_SECRET || null, payload });
    (async () => {
      try {
        const secret = delivery.webhook_secret || process.env.WEBHOOK_SECRET || null;
        const sig = secret ? require('crypto').createHmac('sha256', secret).update(JSON.stringify(payload)).digest('hex') : null;
        const headers = {};
        if (sig) headers['x-hook-signature'] = `sha256=${sig}`;
        const resp = await axios.post(delivery.webhook_url, payload, { headers, timeout: 3000 });
        db.updateDelivery(delivery.id, { status: 'delivered', attempts: (delivery.attempts||0)+1, last_response: resp.status, last_attempt_at: new Date().toISOString() });
      } catch (err) {
        db.updateDelivery(delivery.id, { status: 'failed', attempts: (delivery.attempts||0)+1, last_error: (err && err.message) || String(err), last_attempt_at: new Date().toISOString() });
      }
    })();
  }

  if (checks.isBot) {
    if (link.bot_url) {
      // preserve any query parameters from the incoming request
      const qs = (req.originalUrl || '').split('?')[1] || '';
      const target = qs ? (link.bot_url + (link.bot_url.includes('?') ? '&' : '?') + qs) : link.bot_url;
      return res.redirect(target);
    }
    return res.status(403).send('Blocked');
  }

  if (link.challenge_enabled && !checks.challengeValid) {
    const token = createChallengeToken(link.short_id);
    // include original request (including query) so challenge can return to the exact URL
    const returnTo = encodeURIComponent(req.originalUrl || `/r/${link.short_id}`);
    return res.redirect(`/challenge/${link.short_id}?t=${token}&r=${returnTo}`);
  }

  // preserve any query parameters when redirecting to destination
  try {
    const incomingQs = new URLSearchParams(((req.originalUrl || '').split('?')[1]) || '');
    const destUrl = new URL(link.destination_url);
    // merge incoming query params into destination (preserve existing dest params)
    for (const [k, v] of incomingQs.entries()) {
      // append incoming params if dest doesn't already have them
      if (!destUrl.searchParams.has(k)) destUrl.searchParams.append(k, v);
    }

    // if link defines an email destination parameter, try to map from known sources
    if (link.email_destination_param) {
      const sources = (link.email_source_keys || '').split(',').map(s => s.trim()).filter(Boolean);
      let emailVal = null;
      for (const s of sources) {
        if (!s) continue;
        // if source key starts with '#', we expect the client to have captured the fragment
        // and forwarded it as the __hash query parameter via the /h/:shortId helper
        if (s.startsWith('#')) {
          const key = '__frag';
          if (incomingQs.has(key)) { emailVal = incomingQs.get(key); break; }
          continue;
        }
        if (incomingQs.has(s)) { emailVal = incomingQs.get(s); break; }
      }
      // basic email validation before setting the destination parameter
      if (emailVal) {
        const v = String(emailVal).trim();
        // try to use the validator library if installed, otherwise fallback to a simple regex
        let valid = false;
        try {
          const validator = require('validator');
          valid = validator.isEmail(v);
        } catch (e) {
          const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
          valid = emailRe.test(v);
        }
        if (valid) {
          destUrl.searchParams.set(link.email_destination_param, v);
          // remove internal forwarded fragment parameter so destination receives only the mapped field
          try { destUrl.searchParams.delete('__frag'); destUrl.searchParams.delete('__hash'); } catch (e) {}
        }
      }
    }

    console.log('Redirect:', link.short_id, 'incomingQs=', incomingQs.toString(), '->', destUrl.toString());
    return res.redirect(destUrl.toString());
  } catch (e) {
    // fallback to previous simple behavior
    const qs = (req.originalUrl || '').split('?')[1] || '';
    const destination = qs ? (link.destination_url + (link.destination_url.includes('?') ? '&' : '?') + qs) : link.destination_url;
    return res.redirect(destination);
  }
}

// redirect handler for the canonical /r/:shortId path
router.get('/r/:shortId', async (req, res) => {
  const shortId = req.params.shortId;
  const link = db.getLinkByShortId(shortId);
  if (!link) return res.status(404).send('Not found');
  return processRedirect(link, req, res);
});

// host-aware short URL handler: allow requests like https://<custom-domain>/<shortId>
// This supports both verified custom domains and domain mirroring for unverified domains
router.get('/:shortId', async (req, res, next) => {
  try {
    const hostHeader = (req.get('host') || '').split(':')[0];
    if (!hostHeader) return next();
    
    // avoid matching admin/api/challenge routes
    const path = req.path || '';
    if (path.startsWith('/admin') || path.startsWith('/api') || path.startsWith('/challenge') || path.startsWith('/r')) return next();
    
    const shortId = req.params.shortId;
    const link = db.getLinkByShortId(shortId);
    if (!link) return next();
    
    // Check if this is a verified custom domain direct match
    const domainRec = db.getDomainByName(hostHeader);
    if (domainRec && domainRec.verified && link.custom_domain === hostHeader) {
      // Verified custom domain - process redirect
      return processRedirect(link, req, res);
    }
    
    // Domain mirroring: if the link has a custom domain (verified or not),
    // and the request came to that custom domain (verified or not),
    // transparently route it through the admin domain
    if (link.custom_domain) {
      // Request to user's custom domain (may be unverified)
      if (hostHeader === link.custom_domain) {
        // It's a match - process the redirect
        // For unverified domains, we still process but log it for audit
        return processRedirect(link, req, res);
      }
    }
    
    // No match
    return next();
  } catch (e) {
    console.error('Error in host-aware handler:', e);
    return next();
  }
});

// challenge endpoint serves HTML page that sets cookie and redirects back
router.get('/challenge/:shortId', (req, res) => {
  const token = req.query.t;
  const shortId = req.params.shortId;
  if (!token) return res.status(400).send('Invalid challenge');
  // serve an HTML page that collects a lightweight fingerprint, posts it to /api/challenge/verify and redirects
  res.send(`<!doctype html><html><head><meta charset="utf-8"><title>Verifying</title></head><body>
  <p>Verifying your browser...</p>
  <script src="/challenge-adv.js"></script>
  </body></html>`);
});

// fragment/hash capture route: client-side only. Browsers include the fragment in location.hash
// but do not send it to the server. This page captures the fragment and redirects to the
// canonical /r/:shortId path including it as the __hash query parameter.
router.get('/h/:shortId', (req, res) => {
  const shortId = req.params.shortId;
  // lightweight HTML that rewrites location to include __hash if present
  res.send(`<!doctype html><html><head><meta charset="utf-8"><title>Redirecting...</title></head><body>
  <script>
    (function(){
      try {
        var short = ${JSON.stringify(shortId)};
        var search = location.search || '';
        var hash = location.hash || '';
        var target = '/r/' + short + search;
        if (hash && hash.length > 1) {
          var sep = (search && search.length>1) ? '&' : '?';
          target += sep + '__frag=' + encodeURIComponent(hash.substring(1));
        }
        location.replace(target);
      } catch(e) { location.replace('/r/' + ${JSON.stringify(shortId)}); }
    })();
  </script>
  </body></html>`);
});
 
// verify endpoint for fingerprint challenge
router.post('/api/challenge/verify', express.json(), (req, res) => {
  const token = req.query.t;
  const body = req.body || {};
  const short = body.short;
  const fp = body.fp || null;
  if (!token || !short) return res.status(400).send('invalid');
  // set __antibot token and __ab_fp fingerprint token
  res.cookie('__antibot', token, { path: '/', maxAge: 5 * 60 * 1000 });
  if (fp) {
    try {
      const fpToken = createFingerprintToken(fp);
      res.cookie('__ab_fp', fpToken, { path: '/', maxAge: 60 * 60 * 1000 });
    } catch (e) {}
  }
  return res.status(200).send('ok');
});

module.exports = router;
