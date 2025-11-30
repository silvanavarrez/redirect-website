const db = require('../src/db');
const express = require('express');
const axios = require('axios');

(async function(){
  try {
    const domain = 'local-test.example';
    const d = db.addDomain(domain, 'tester', false);
    console.log('Added domain:', d.domain);
    console.log('Verification token:', d.verification_token);

    // start a tiny HTTP server that serves the verification file
    const app = express();
    const routePath = `/.well-known/antibot-verify-${d.verification_token}.txt`;
    app.get(routePath, (req, res) => {
      res.type('text').send(d.verification_token);
    });

    const server = app.listen(5002, () => {
      console.log('Serving verification file at http://127.0.0.1:5002' + routePath);
      // small delay to ensure the server socket is ready before the client fetch
      setTimeout(async () => {
        try {
          const url = `http://127.0.0.1:5002${routePath}`;
          const resp = await axios.get(url, { timeout: 5000 });
          if (resp && String(resp.data).includes(d.verification_token)) {
            console.log('Token fetched from local HTTP server, simulating verification...');
            db.verifyDomain(domain);
            const after = db.getDomainByName(domain);
            console.log('Domain record after verify:', after);
          } else {
            console.log('Token not present at fetched URL');
          }
        } catch (e) {
          console.error('HTTP fetch failed:', e.message);
        } finally {
          server.close(() => process.exit(0));
        }
      }, 200);
    });
  } catch (e) {
    console.error('Test failed:', e && e.message);
    process.exit(1);
  }
})();
