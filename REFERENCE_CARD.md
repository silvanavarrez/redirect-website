# 📋 Feature Reference Card

## Domain Mirroring - How It Works

### Problem Solved
```
BEFORE: User adds custom domain
  ❌ Must change DNS CNAME records
  ❌ Requires DNS provider access
  ❌ DNS propagation delays (5min-24hrs)
  ❌ Technical knowledge required
  ❌ Risk of misconfiguration

AFTER: User adds custom domain
  ✅ NO DNS changes needed
  ✅ Works immediately after verification
  ✅ App-level routing (Host header matching)
  ✅ User-friendly verification (3 methods)
  ✅ Transparent to end users
```

### Setup Flow

```
┌─────────────────────────────────────────────────────┐
│ STEP 1: Admin Creates Primary Domain                │
├─────────────────────────────────────────────────────┤
│ Admin goes to: Domains → "+ Add Domain"             │
│ Enters: redirect.example.com                        │
│ Result: ✓ Verified (admin controls this)            │
└─────────────────────────────────────────────────────┘
            ↓
┌─────────────────────────────────────────────────────┐
│ STEP 2: User Adds Custom Domain                     │
├─────────────────────────────────────────────────────┤
│ User goes to: Domains → "+ Add Domain"              │
│ Enters: user.custom.com                             │
│ System: Generates verification token                │
│ Status: ○ Pending (needs proof of ownership)        │
└─────────────────────────────────────────────────────┘
            ↓
┌─────────────────────────────────────────────────────┐
│ STEP 3: Verify Ownership (Choose 1 Method)          │
├─────────────────────────────────────────────────────┤
│                                                      │
│ 🔹 HTTP File Method (Fastest)                       │
│    Upload: .well-known/antibot-verify-TOKEN.txt     │
│    Content: TOKEN                                   │
│    Check: curl https://user.custom.com/...          │
│                                                      │
│ 🔹 DNS TXT Method (Standard)                        │
│    Record: @ (root)                                 │
│    Type: TXT                                        │
│    Value: "antibot-verify=TOKEN"                    │
│    Check: dig TXT user.custom.com                   │
│                                                      │
│ 🔹 CNAME Method (Most Secure)                       │
│    Record: @ (or subdomain)                         │
│    Type: CNAME                                      │
│    Value: antibot-TOKEN.verify.example.com          │
│    Check: dig CNAME user.custom.com                 │
│                                                      │
│ Status: ○ Pending → ✓ Verified (auto or manual)     │
└─────────────────────────────────────────────────────┘
            ↓
┌─────────────────────────────────────────────────────┐
│ STEP 4: Create Links with Custom Domain             │
├─────────────────────────────────────────────────────┤
│ User goes to: Dashboard → "+ Create Link"           │
│ Fills:                                              │
│   Short ID: mylink                                  │
│   Destination: https://example.com                  │
│   Custom Domain: user.custom.com (✓ Verified)       │
│ Result: Link created                                │
│                                                      │
│ Public URL: https://user.custom.com/mylink          │
└─────────────────────────────────────────────────────┘
            ↓
┌─────────────────────────────────────────────────────┐
│ STEP 5: Share & Track                               │
├─────────────────────────────────────────────────────┤
│ User shares: https://user.custom.com/mylink         │
│                                                      │
│ When someone clicks:                                │
│  ✓ Anti-bot checks run                              │
│  ✓ Click logged to analytics                        │
│  ✓ Webhook delivered (if configured)                │
│  ✓ User redirected (or challenge shown)             │
│  ✓ Stats updated                                    │
│                                                      │
│ User sees analytics in: Dashboard & Analytics       │
└─────────────────────────────────────────────────────┘
```

---

## Request Flow (Technical)

```
User Browser
    │
    ├─ DNS Lookup (wherever user.custom.com points)
    │
    ├─ HTTPS Connection to Admin Server
    │
    ├─ HTTP Request:
    │  │ GET /mylink HTTP/1.1
    │  │ Host: user.custom.com
    │  └─ (other headers)
    │
    ├─ Express Router Receives
    │  │
    │  ├─ Is this /admin, /api, /challenge, /r? → No
    │  │
    │  ├─ Extract Host header → user.custom.com
    │  │
    │  ├─ Extract shortId from path → mylink
    │  │
    │  └─ Check Host-Aware Router:
    │     │
    │     ├─ Is host a registered domain? ✓ Yes
    │     │
    │     ├─ Does link exist? ✓ Yes
    │     │
    │     ├─ Does link.custom_domain == host? ✓ Yes
    │     │
    │     └─ MATCH! → Process redirect
    │
    ├─ Process Redirect:
    │  ├─ Anti-bot checks
    │  │  ├─ User-Agent analysis
    │  │  ├─ IP/ASN lookup
    │  │  ├─ Fingerprint validation
    │  │  └─ Challenge if needed
    │  │
    │  ├─ Log click to database
    │  │  ├─ IP: 192.168.1.1
    │  │  ├─ UA: Mozilla/5.0...
    │  │  ├─ Country: US
    │  │  ├─ ASN: 12345
    │  │  ├─ Bot: No
    │  │  └─ Fingerprint: valid
    │  │
    │  ├─ Deliver webhook (if configured)
    │  │  ├─ POST to webhook_url
    │  │  ├─ Include click data
    │  │  ├─ Sign with HMAC-SHA256
    │  │  └─ Queue retry if failed
    │  │
    │  ├─ JS Challenge (if enabled)
    │  │  ├─ Redirect to /challenge/:shortId
    │  │  ├─ Collect browser fingerprint
    │  │  ├─ Validate fingerprint
    │  │  └─ Set __antibot cookie
    │  │
    │  └─ Final Redirect
    │     ├─ HTTP 302
    │     ├─ Location: https://example.com
    │     └─ Send to browser
    │
    └─ Browser follows redirect
       └─ User lands on destination_url
```

---

## Admin Panel Features

### 1. Dashboard
- 📊 View all links at a glance
- 📈 Total clicks, passed, blocked stats
- 🔗 Quick access to link details
- ⚙️ Quick actions (view, delete)

### 2. Domains
- 🌐 Manage all custom domains
- ✓ Status indicators (Verified/Pending)
- 🔄 Quick verify/delete actions
- 👤 Owner management
- 🔍 Detail view for each domain

### 3. Domain Detail
- 📋 Full domain information
- 🔐 Ownership transfer
- ✅ Three verification methods
- 🔍 AJAX real-time verification check
- 📜 Audit log of actions
- 🗑️ Delete domain

### 4. Create Link
- 📝 Short ID (e.g., mylink)
- 🎯 Destination URL
- 🤖 Bot fallback URL (optional)
- 🪝 Webhook URL & secret
- 🌐 Custom domain selection
- ⚙️ Challenge enable/disable

### 5. Analytics
- 📊 Stats by link
- 🌏 Breakdown by country
- 🌐 Breakdown by browser/UA
- 📥 CSV export
- 🔍 Date range filtering

### 6. Link Detail
- 📈 Full analytics for one link
- 🗺️ Geographic distribution
- 🌐 Browser breakdown
- 📋 Detailed click log
- ⏱️ Timestamp for each click

---

## API Endpoints

### Redirect Endpoints
```
GET /r/:shortId
  Description: Canonical redirect path
  Example: https://redirect.example.com/r/abc123
  Response: 302 redirect or challenge

GET /:shortId (Host: user.custom.com)
  Description: Custom domain redirect (via Host header)
  Example: https://user.custom.com/abc123
  Response: 302 redirect or challenge

GET /challenge/:shortId?t=TOKEN
  Description: JS challenge page
  Response: HTML with fingerprinting script

POST /api/challenge/verify
  Description: Verify fingerprint challenge
  Body: { short: "abc123", fp: "fingerprint_hash" }
  Response: Sets __antibot cookie
```

### Admin Endpoints
```
GET /admin
  Description: Dashboard
  Auth: Required
  
GET /admin/domains
  Description: List all domains
  
POST /admin/domains
  Description: Add new domain
  Body: { domain, owner, verified }
  
GET /admin/domains/:domain
  Description: Domain detail
  
POST /admin/domains/:domain/verify
  Description: Manual verification
  
POST /admin/domains/:domain/check.json
  Description: AJAX verification check
  Response: { ok: boolean, last_attempt: datetime }
  
POST /admin/domains/:domain/delete
  Description: Delete domain
  
POST /admin/domains/:domain/transfer
  Description: Transfer ownership
  Body: { new_owner: "username" }
  
GET /admin/analytics
  Description: Analytics dashboard
  
GET /admin/links/new
  Description: Create link form
  
POST /admin/links
  Description: Create link
  Body: { short_id, destination_url, bot_url, webhook_url, webhook_secret, custom_domain, challenge_enabled }
```

---

## UI Design System

### Color Palette
| Name | Hex | Usage |
|------|-----|-------|
| Primary | #667eea | Buttons, gradients |
| Secondary | #764ba2 | Gradient end |
| Success | #e6ffed | Success alerts |
| Success Border | #64b7f0 | Success alert border |
| Error | #fff0f0 | Error alerts |
| Error Border | #f1c0c0 | Error alert border |
| Info | #e3f2fd | Info alerts |
| Info Border | #90caf9 | Info alert border |
| Background | #f9f9f9 | Card backgrounds |
| Border | #e0e0e0 | Borders |
| Text Primary | #333 | Main text |
| Text Secondary | #666 | Secondary text |
| Text Tertiary | #999 | Tertiary text |

### Components
```
Button States:
  Primary (default): Gradient purple
  Primary (hover): Lifted + shadow
  Secondary: Flat gray
  Secondary (hover): Darker gray
  Danger: Red
  Danger (hover): Darker red

Input States:
  Default: Gray border
  Focus: Purple border + shadow
  Error: Red border
  Disabled: Gray background

Card:
  Default: White background, rounded, shadow
  Hover: Lifted, enhanced shadow
  Dark: Gray background

Badge:
  Success: Green background, green text
  Danger: Red background, red text
  Info: Blue background, blue text
```

### Typography
- **Font Stack**: System fonts (-apple-system, BlinkMacSystemFont, Segoe UI, Roboto)
- **Headings**: Bold, large sizes
- **Body**: 1rem base, 1.6 line-height
- **Code**: Monospace, gray background

---

## Database Schema Summary

### Links
```json
{
  "id": 1,
  "short_id": "abc123",
  "destination_url": "https://example.com",
  "bot_url": "https://example.com/bot",
  "webhook_url": "https://webhook.example.com/endpoint",
  "webhook_secret": "secret_key",
  "custom_domain": "user.custom.com",
  "challenge_enabled": true,
  "created_at": "2025-11-27T10:00:00Z"
}
```

### Domains
```json
{
  "id": 1,
  "domain": "user.custom.com",
  "owner": "admin",
  "verified": true,
  "verification_token": "abc123def456...",
  "expires_at": "2026-11-27T10:00:00Z",
  "last_verification_attempt": "2025-11-27T09:55:00Z"
}
```

### Clicks
```json
{
  "id": 1,
  "link_id": 1,
  "ip": "192.168.1.1",
  "user_agent": "Mozilla/5.0...",
  "asn": "12345",
  "country": "US",
  "is_bot": false,
  "passed_js": true,
  "fingerprint": "abc123hash",
  "timestamp": "2025-11-27T10:30:00Z"
}
```

---

## Verification Status Indicators

| Status | Badge | Meaning | What to Do |
|--------|-------|---------|-----------|
| ✓ Verified | Green | Domain ownership proven | Use in links |
| ○ Pending | Red | Waiting for verification | Upload token or DNS record |
| ⚠️ Failed | Yellow | Last check failed | Check token placement |
| — Expired | Gray | Token TTL passed | Renew verification |

---

## Troubleshooting Guide

### Domain Not Accessible
**Problem**: When visiting custom domain, get 404
**Checklist**:
- [ ] Domain verified? (check status)
- [ ] Link exists with that short ID?
- [ ] Link has custom_domain set?
- [ ] Request Host header matches?
- [ ] No typos in domain/short ID?

### Verification Failing
**Problem**: Domain won't verify
**Checklist**:
- [ ] Token placed correctly?
- [ ] HTTPS is working?
- [ ] DNS has propagated?
- [ ] Token format exact (no spaces)?
- [ ] TTL on DNS record expired?

### Analytics Not Recording
**Problem**: Clicks not showing in analytics
**Checklist**:
- [ ] Link was created and saved?
- [ ] Clicks actually happening?
- [ ] Database file writable?
- [ ] No errors in server logs?

---

## Performance Tips

1. **Verification**: HTTP file method is fastest (10-30ms check)
2. **Webhooks**: Run async, don't block redirects
3. **Database**: File-based works for ~100k clicks/day
4. **Scaling**: Add caching for frequently hit links
5. **Analytics**: CSV export for bulk analysis

---

## Security Checklist

- ✅ Domain verification proves ownership
- ✅ Passwords hashed with bcryptjs
- ✅ Webhooks HMAC-signed
- ✅ Session cookies secure
- ✅ Rate limiting enabled
- ✅ Helmet security headers
- ✅ Anti-bot multi-layered
- ✅ Audit logs created for actions

---

**Questions?** Refer to QUICK_START.md for user guide or DOMAIN_MIRRORING.md for technical details.
