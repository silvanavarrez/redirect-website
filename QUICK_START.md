# 🚀 AntiBot Redirect Platform - Quick Start Guide

## Login Credentials
```
Username: admin
Password: admin
```

## 📊 Key Features Implemented

### 1. **Domain Mirroring (Domain Forwarding)**
Your custom domains work transparently without requiring DNS changes!

**How it works:**
- Admin adds primary domain: `redirect.example.com`
- User adds custom domain: `user.custom.com` (verified or unverified)
- User creates link: short ID `abc` with `custom_domain: user.custom.com`
- **No DNS needed!** Requests to `https://user.custom.com/abc` automatically route through your admin domain
- Platform handles routing at the app level - user domains become aliases

**Verification Methods** (Choose one):
1. **HTTP File** (Fastest): Place token at `https://user.custom.com/.well-known/antibot-verify-TOKEN.txt`
2. **DNS TXT**: Add TXT record with token value
3. **CNAME**: Create CNAME pointing to admin domain token pattern

### 2. **Professional UI Design**
Beautiful, modern interface with:
- ✨ Purple gradient theme (#667eea to #764ba2)
- 📱 Fully responsive (mobile, tablet, desktop)
- 🎯 Clear visual hierarchy
- ⚡ Smooth animations and transitions
- 🎨 Color-coded status badges
- 📊 Data-rich tables with hover effects

### 3. **Anti-Bot Protection**
Multi-layered security:
- 🤖 User-Agent analysis (detects common bots)
- 🌍 IP/ASN geolocation and blocklisting
- 🔐 JavaScript challenge system (browser fingerprinting)
- 🎨 Canvas fingerprinting
- 📍 Country/ASN filtering

### 4. **Analytics & Reporting**
Track link performance:
- 📈 Total clicks, passed, blocked counts
- 🌏 Breakdown by country
- 🌐 Breakdown by browser/user-agent
- 📊 Real-time statistics
- 📥 CSV export

### 5. **Webhook Delivery**
Receive notifications of link clicks:
- 🔗 Per-link webhook URLs
- 🔐 HMAC-SHA256 signature verification
- 🔄 Automatic retry (max 5 attempts)
- 📋 Delivery tracking and history

---

## 🎮 Using the Platform

### Step 1: Login
```
Go to http://localhost:3000/admin
Username: admin
Password: admin
```

### Step 2: Add Custom Domain
1. Click "Domains" in navbar
2. Fill in domain name (e.g., `short.example.com`)
3. Set owner (default: `admin`)
4. Click "+ Add Domain"

### Step 3: Verify Domain
1. Click "Details" on your domain
2. Choose verification method:
   - **HTTP File**: Upload token to `.well-known/antibot-verify-<TOKEN>.txt`
   - **DNS TXT**: Add TXT record with token
   - **CNAME**: Point CNAME to provided target
3. Click "Check now (AJAX)" for real-time verification
4. Once verified, click "✓ Mark as Verified"

### Step 4: Create Redirect Link
1. Click "Dashboard" then "+ Create Link"
2. Fill in:
   - **Short ID**: Your custom short code (e.g., `mylink`)
   - **Destination URL**: Where to redirect (e.g., `https://example.com`)
   - **Custom Domain**: (Optional) Select your verified domain
   - **Bot URL**: (Optional) Fallback for detected bots
   - **Webhook URL**: (Optional) Get notifications of clicks
3. Enable/disable JavaScript challenge (recommended: enabled)
4. Click "✓ Create Link"

### Step 5: Share Your Link
- **Standard**: `https://localhost:3000/r/<shortId>`
- **Custom domain**: `https://<custom-domain>/<shortId>`

### Step 6: Monitor Analytics
1. Click "Analytics" in navbar
2. View statistics by link
3. Click link to see:
   - Country breakdown
   - Browser breakdown
   - Recent clicks with details

---

## 🔗 Domain Mirroring Example

**Setup:**
```
Admin domain: redirect.example.com
User domain:  user.custom.com (added to system, verified)
Link short ID: abc123
```

**How routing works:**
```
User visits: https://user.custom.com/abc123

Server detects:
  ✓ Host header = user.custom.com
  ✓ Short ID = abc123
  ✓ Link found with custom_domain = user.custom.com

Actions:
  1. Anti-bot checks (UA, IP, ASN, fingerprint)
  2. Log click to database
  3. Deliver webhook (if configured)
  4. JavaScript challenge (if enabled)
  5. Redirect to destination_url

Result: User is redirected, but their domain URL is preserved in browser history!
```

**User Dashboard**: Users see their custom domain working as if it's directly configured - no DNS expertise needed!

---

## 🎨 UI Tour

### Dashboard
- 📝 View all links at a glance
- 📊 Quick stats (total, passed, blocked)
- ⚙️ Action buttons (view, delete)
- ✨ Responsive table with badges

### Domains
- 🌐 Manage all custom domains
- 📋 Status indicators (Verified/Pending)
- 🔄 Bulk actions (verify, delete)
- 🎯 Ownership transfer
- ✅ AJAX real-time verification check

### Link Detail
- 📈 Analytics for specific link
- 🗺️ Geographic distribution
- 🌐 Browser/User-Agent breakdown
- 📊 Detailed click log
- 🔍 Date range filtering

### Create Link
- 📝 Intuitive multi-step form
- 💡 Help text and examples
- 🪝 Webhook configuration guide
- 🔐 Challenge settings
- 💼 Professional layout

---

## 🔧 Configuration

### Environment Variables (`.env`)
```
NODE_ENV=production
PORT=3000
WEBHOOK_SECRET=your-default-webhook-secret
ADMIN_PASSWORD=admin  # Default admin password
```

### Database Location
```
data/db.json  # All data stored here
```

### Background Workers
- **Webhook Retry**: Every 30 seconds (max 5 attempts)
- **Domain Verification**: Every 5 minutes

---

## 🛡️ Security Features

- ✅ Password hashing (bcryptjs)
- ✅ HMAC-SHA256 webhook signatures
- ✅ JWT tokens for challenges
- ✅ Session cookies with secure flags
- ✅ Rate limiting (express-rate-limit)
- ✅ Helmet security headers
- ✅ CSRF protection via session

---

## 📱 Responsive Design

Works perfectly on:
- 📱 Mobile (480px+)
- 📋 Tablet (768px+)
- 🖥️ Desktop (1920px+)

All views automatically adapt to screen size with:
- Stacked layouts on mobile
- Grid layouts on desktop
- Touch-friendly buttons
- Readable typography

---

## 🎯 What Makes This Special

1. **No DNS Changes Needed**: Domain mirroring means users don't need to touch DNS settings
2. **Beautiful & Professional**: Modern gradient design suitable for SaaS products
3. **Production-Ready**: Multi-layered anti-bot, webhooks, analytics
4. **Developer-Friendly**: Clear code structure, comprehensive logging
5. **Scalable**: Ready for multi-user, premium features, and advanced analytics

---

## 🚀 Next Steps (Future Enhancements)

- [ ] User accounts and premium tiers
- [ ] Advanced analytics (charts, graphs)
- [ ] API authentication tokens
- [ ] Rate limiting per link
- [ ] Custom branded redirect pages
- [ ] Email notifications
- [ ] 2FA for admin
- [ ] Dark mode toggle
- [ ] Database migration to PostgreSQL

---

**Enjoy your professional AntiBot Redirect Platform! 🎉**
