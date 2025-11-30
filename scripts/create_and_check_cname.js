const db = require('../src/db');
const dns = require('dns').promises;

async function run(domain) {
  if (!domain) {
    console.error('Usage: node create_and_check_cname.js <domain>');
    process.exit(2);
  }
  // ensure domain exists in DB
  let d = db.getDomainByName(domain);
  if (!d) {
    d = db.addDomain(domain, 'self', false);
    console.log('Created domain record for', domain);
  } else {
    console.log('Found existing domain record for', domain);
  }
  console.log('Verification token:', d.verification_token);
  const cnameBase = process.env.CNAME_VERIFY_BASE || 'verify.example.com';
  const example = `antibot-${d.verification_token}.${cnameBase}`;
  console.log('Suggested CNAME target to add at your DNS provider:');
  console.log(`  Type: CNAME`);
  console.log(`  Name: @ (or a subdomain like 'www')`);
  console.log(`  Value: ${example}`);

  // try resolving CNAMEs now
  try {
    const cnames = await dns.resolveCname(domain);
    console.log('CNAME records resolved for', domain, cnames);
    const matched = cnames.some(t => String(t).includes(d.verification_token));
    if (matched) {
      console.log('Token found in CNAME target(s) — calling verifyDomain()...');
      db.verifyDomain(domain);
      console.log('Domain marked verified. Expires at:', db.getDomainByName(domain).expires_at);
      process.exit(0);
    } else {
      console.log('Token not found in current CNAME targets. You need to add the CNAME at your DNS provider and wait for propagation.');
      process.exit(0);
    }
  } catch (e) {
    console.log('Could not resolve CNAME for', domain, '-', e.message);
    console.log('If you just added the CNAME, wait a few minutes and try again.');
    process.exit(0);
  }
}

run(process.argv[2]);
