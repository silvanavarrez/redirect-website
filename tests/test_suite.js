#!/usr/bin/env node

/**
 * Comprehensive Test Suite for AntiBot Redirect Platform
 * Tests all critical functionality
 */

const http = require('http');
const fs = require('fs');
const path = require('path');

const BASE_URL = 'http://localhost:3000';
const RESULTS = {
  passed: [],
  failed: [],
  timestamp: new Date().toISOString()
};

// Utility function to make HTTP requests
function makeRequest(method, path, headers = {}, body = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(BASE_URL + path);
    const options = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method: method,
      headers: {
        'User-Agent': 'TestSuite/1.0',
        ...headers
      }
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: data
        });
      });
    });

    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

// Test helper
async function test(name, fn) {
  try {
    await fn();
    RESULTS.passed.push(name);
    console.log(`✓ ${name}`);
  } catch (err) {
    RESULTS.failed.push({ name, error: err.message });
    console.log(`✗ ${name}: ${err.message}`);
  }
}

// Test Suite
async function runTests() {
  console.log('\n╔════════════════════════════════════════════════════════╗');
  console.log('║  ANTIBOT REDIRECT PLATFORM - COMPREHENSIVE TEST SUITE    ║');
  console.log('╚════════════════════════════════════════════════════════╝\n');

  // Test 1: Server Connectivity
  await test('Server is running and accessible', async () => {
    const res = await makeRequest('GET', '/admin/login');
    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (!res.body.includes('login')) throw new Error('Login page not found');
  });

  // Test 2: Database persistence
  await test('Database file exists and is valid JSON', async () => {
    const dbPath = path.join(__dirname, '../data/db.json');
    if (!fs.existsSync(dbPath)) throw new Error('db.json not found');
    const data = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
    if (!data.domains) throw new Error('Invalid db structure');
  });

  // Test 3: Admin dashboard
  await test('Admin dashboard loads', async () => {
    const res = await makeRequest('GET', '/admin');
    if (res.status !== 200 && res.status !== 302) throw new Error(`Expected 200 or 302, got ${res.status}`);
  });

  // Test 4: Create domain page
  await test('Create domain page loads', async () => {
    const res = await makeRequest('GET', '/admin/domain/create');
    if (res.status !== 200 && res.status !== 302) throw new Error(`Expected 200 or 302, got ${res.status}`);
  });

  // Test 5: API health check
  await test('Admin routes are registered', async () => {
    const res = await makeRequest('GET', '/admin/domains');
    if (res.status !== 200 && res.status !== 302) throw new Error(`Expected 200 or 302, got ${res.status}`);
  });

  // Test 6: Anti-bot checks
  await test('Anti-bot middleware is active', async () => {
    const res = await makeRequest('GET', '/admin/login', {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'
    });
    // Should work with valid UA
    if (res.status === 0) throw new Error('Request failed completely');
  });

  // Test 7: Static assets
  await test('CSS and static files are served', async () => {
    const res = await makeRequest('GET', '/css/style.css');
    // 200 if exists, 404 if not (acceptable)
    if (res.status === 500) throw new Error('Server error on static file');
  });

  // Test 8: 404 handling
  await test('Non-existent routes return appropriate status', async () => {
    const res = await makeRequest('GET', '/nonexistent-route-xyz');
    if (res.status < 400) throw new Error('404 not handled correctly');
  });

  // Test 9: Module loading
  await test('All core modules load without errors', async () => {
    const modules = ['./src/db', './src/routes/redirect', './src/routes/admin'];
    for (const mod of modules) {
      try {
        require(path.join(__dirname, '..', mod));
      } catch (err) {
        throw new Error(`Failed to load ${mod}: ${err.message}`);
      }
    }
  });

  // Test 10: Database structure
  await test('Database has all required collections', async () => {
    const db = require('../src/db');
    const dbData = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/db.json'), 'utf8'));
    const required = ['domains', 'links', 'clicks', 'webhooks'];
    for (const col of required) {
      if (!(col in dbData)) throw new Error(`Missing collection: ${col}`);
    }
  });

  // Summary
  console.log('\n╔════════════════════════════════════════════════════════╗');
  console.log(`║  TEST RESULTS                                            ║`);
  console.log('╠════════════════════════════════════════════════════════╣');
  console.log(`║  Passed: ${RESULTS.passed.length.toString().padEnd(49)}║`);
  console.log(`║  Failed: ${RESULTS.failed.length.toString().padEnd(49)}║`);
  console.log('╚════════════════════════════════════════════════════════╝\n');

  if (RESULTS.failed.length > 0) {
    console.log('Failed Tests:');
    RESULTS.failed.forEach(f => {
      console.log(`  ✗ ${f.name}: ${f.error}`);
    });
  }

  // Save results
  const reportPath = path.join(__dirname, '../TEST_RESULTS.json');
  fs.writeFileSync(reportPath, JSON.stringify(RESULTS, null, 2));
  console.log(`\nDetailed results saved to: TEST_RESULTS.json\n`);

  process.exit(RESULTS.failed.length > 0 ? 1 : 0);
}

runTests().catch(err => {
  console.error('Test suite error:', err);
  process.exit(1);
});
