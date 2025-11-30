// Advanced challenge script: canvas fingerprint + mouse timing
(async function(){
  function sha256Hex(str) {
    const enc = new TextEncoder();
    return crypto.subtle.digest('SHA-256', enc.encode(str)).then(h=>{
      return Array.from(new Uint8Array(h)).map(b=>b.toString(16).padStart(2,'0')).join('');
    });
  }

  function canvasHash() {
    try {
      const c = document.createElement('canvas');
      c.width = 200; c.height = 50;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#f60'; ctx.fillRect(0,0,200,50);
      ctx.fillStyle = '#069'; ctx.font = '18px Arial'; ctx.fillText('Antibot', 2, 30);
      return c.toDataURL();
    } catch(e) { return null; }
  }

  function collectBasic() {
    return {
      ua: navigator.userAgent,
      lang: navigator.language,
      platform: navigator.platform,
      hw: navigator.hardwareConcurrency||0,
      mem: navigator.deviceMemory||0,
      tz: Intl.DateTimeFormat().resolvedOptions().timeZone||'',
      screen: { w: screen.width, h: screen.height, colorDepth: screen.colorDepth },
      plugins: (navigator.plugins && navigator.plugins.length) || 0,
      webdriver: navigator.webdriver || false,
      touch: !!('ontouchstart' in window) || (navigator.maxTouchPoints>0)
    };
  }

  // measure mouse/timing for 2s
  function collectMouseTiming() {
    return new Promise(resolve=>{
      const start = performance.now();
      let first = null; let moves = 0;
      function mm(e){ if (!first) first = performance.now() - start; moves++; }
      window.addEventListener('mousemove', mm);
      setTimeout(()=>{ window.removeEventListener('mousemove', mm); resolve({ firstMouseTime: first, moveCount: moves }); }, 2000);
    });
  }

  const token = new URL(location.href).searchParams.get('t');
  const short = location.pathname.split('/').pop();
  const basic = collectBasic();
  const canvas = canvasHash();
  const canvasHex = canvas ? await sha256Hex(canvas) : null;
  const mouse = await collectMouseTiming();

  const fp = Object.assign({}, basic, { canvasHash: canvasHex, mouse });
  try {
    await fetch('/api/challenge/verify?t='+encodeURIComponent(token), { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ short, fp }) });
  } catch(e) {}
  // if a return path was provided (r), go back to it; otherwise fall back to /r/:short
  const returnTo = new URL(location.href).searchParams.get('r');
  if (returnTo) {
    try {
      // decodeURIComponent in case it was encoded by the server
      const decoded = decodeURIComponent(returnTo);
      // only allow same-origin paths or absolute URLs for this origin to avoid open redirects
      if (decoded.startsWith('/') || decoded.startsWith(location.origin)) {
        location.href = decoded;
      } else {
        location.href = '/r/'+short;
      }
    } catch (e) {
      location.href = '/r/'+short;
    }
  } else {
    location.href = '/r/'+short;
  }
})();
