const fs = require('fs');
const path = require('path');

console.log('\n╔════════════════════════════════════════════════════════╗');
console.log('║  LOCAL VERIFICATION TESTS                              ║');
console.log('╚════════════════════════════════════════════════════════╝\n');

const tests = [];

// Test 1: Database
try {
  const dbPath = path.join(__dirname, 'data/db.json');
  const db = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
  const required = ['links', 'clicks', 'domains', 'webhooks', 'admins'];
  const missing = required.filter(col => !(col in db));
  if (missing.length === 0) {
    tests.push({ name: 'Database structure complete', status: '✓' });
  } else {
    tests.push({ name: 'Database missing: ' + missing.join(', '), status: '✗' });
  }
} catch (e) {
  tests.push({ name: 'Database load error: ' + e.message, status: '✗' });
}

// Test 2: Module loading
const modules = ['./src/db.js', './src/routes/redirect.js', './src/routes/admin.js', './src/server.js'];
modules.forEach(mod => {
  try {
    require(mod);
    tests.push({ name: 'Module: ' + mod, status: '✓' });
  } catch (e) {
    tests.push({ name: 'Module: ' + mod + ' - ' + e.message.split('\n')[0], status: '✗' });
  }
});

// Test 3: View files
const views = ['dashboard.ejs', 'domains.ejs', 'domain_detail.ejs', 'create.ejs', 'analytics.ejs', 'link_detail.ejs', 'login.ejs'];
views.forEach(view => {
  const viewPath = path.join(__dirname, 'views', view);
  if (fs.existsSync(viewPath)) {
    tests.push({ name: 'View: ' + view, status: '✓' });
  } else {
    tests.push({ name: 'View: ' + view + ' (missing)', status: '✗' });
  }
});

// Test 4: Config file
if (fs.existsSync(path.join(__dirname, 'package.json'))) {
  tests.push({ name: 'package.json exists', status: '✓' });
}

// Print results
tests.forEach(t => {
  console.log(`${t.status} ${t.name}`);
});

const passed = tests.filter(t => t.status === '✓').length;
const total = tests.length;

console.log(`\n╔════════════════════════════════════════════════════════╗`);
console.log(`║  Results: ${passed}/${total} tests passed`.padEnd(57) + '║');
console.log(`╚════════════════════════════════════════════════════════╝\n`);

console.log('📊 Database Summary:');
try {
  const dbPath = path.join(__dirname, 'data/db.json');
  const db = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
  console.log(`  • Links created: ${db.links.length}`);
  console.log(`  • Domains registered: ${db.domains.length}`);
  console.log(`  • Total clicks: ${db.clicks.length}`);
  console.log(`  • Webhooks: ${db.webhooks.length}`);
  console.log(`  • Admin accounts: ${db.admins.length}`);
} catch (e) {
  console.log('  Error reading database');
}

process.exit(passed === total ? 0 : 1);
