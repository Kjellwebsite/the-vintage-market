// Misst die Handy-Fassung: Ladegewicht, LCP, lange Aufgaben, Tippflächen, Schriftgrößen. node tools/handymess.mjs [url]
import puppeteer from 'puppeteer-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib';
// dist-Server im selben Prozess: misst die gebaute Fassung mit gzip, ohne einen eigenen Server zu starten
const TYP = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.woff2': 'font/woff2', '.json': 'application/json', '.svg': 'image/svg+xml' };
let url = process.argv[2] || 'http://localhost:4932/';
if (url === 'dist') {
  const srv = http.createServer((req, res) => {
    let f = path.join('dist', decodeURIComponent(req.url.split('?')[0]));
    if (f.endsWith('/') || !fs.existsSync(f)) f = 'dist/index.html';
    const ext = path.extname(f); const roh = fs.readFileSync(f);
    const packen = ['.html', '.js', '.css', '.json'].includes(ext);
    res.writeHead(200, { 'content-type': TYP[ext] || 'application/octet-stream', ...(packen ? { 'content-encoding': 'gzip' } : {}), 'cache-control': 'no-store' });
    res.end(packen ? zlib.gzipSync(roh) : roh);
  }).listen(4939);
  process.on('exit', () => srv.close());
  url = 'http://localhost:4939/';
}
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--hide-scrollbars', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
const cdp = await page.createCDPSession();
await cdp.send('Network.enable');
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
const groessen = {};
cdp.on('Network.loadingFinished', (e) => (groessen[e.requestId] = (groessen[e.requestId] || 0) + e.encodedDataLength));
const arten = {};
cdp.on('Network.responseReceived', (e) => (arten[e.requestId] = [e.type, e.response.url.split('/').pop().split('?')[0]]));
await page.evaluateOnNewDocument(() => {
  window.__m = { lcp: 0, lcpEl: '', lang: 0, cls: 0 };
  new PerformanceObserver((l) => { for (const e of l.getEntries()) { window.__m.lcp = e.startTime; window.__m.lcpEl = (e.element?.tagName || '') + ' ' + (e.url || '').split('/').pop(); } }).observe({ type: 'largest-contentful-paint', buffered: true });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__m.lang += Math.max(0, e.duration - 50); }).observe({ type: 'longtask', buffered: true });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__m.cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
});
const t0 = Date.now();
await page.goto(url, { waitUntil: 'networkidle0', timeout: 90000 });
const ladezeit = Date.now() - t0;
await new Promise((r) => setTimeout(r, 1500));
const erst = await page.evaluate(() => window.__m);
const proArt = {};
let summe = 0;
const dicke = [];
for (const [id, n] of Object.entries(groessen)) { const [art, name] = arten[id] || ['?', '?']; proArt[art] = (proArt[art] || 0) + n; summe += n; dicke.push([Math.round(n / 1024), name]); }
dicke.sort((a, b) => b[0] - a[0]);
// Tippflächen und kleine Schrift
const flaechen = await page.evaluate(() => {
  const klein = [];
  for (const e of document.querySelectorAll('a, button, input')) {
    if (e.closest('[hidden], [inert], .wahl') || !e.offsetParent) continue;
    const r = e.getBoundingClientRect();
    if (r.width && (r.height < 40 || r.width < 40)) klein.push(`${(e.textContent || e.getAttribute('aria-label') || e.tagName).trim().slice(0, 22)} ${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  const schrift = {};
  for (const e of document.querySelectorAll('main *, header *, footer *')) {
    if (![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) || !e.offsetParent) continue;
    const f = Math.round(parseFloat(getComputedStyle(e).fontSize));
    schrift[f] = (schrift[f] || 0) + 1;
  }
  return { klein: [...new Set(klein)], schrift, hoehe: document.documentElement.scrollHeight, bildschirme: +(document.documentElement.scrollHeight / innerHeight).toFixed(1) };
});
// Rollen: lange Aufgaben beim Durchscrollen
await page.evaluate(() => (window.__m.lang = 0));
const h = flaechen.hoehe;
for (let y = 0; y < h; y += 420) { await page.evaluate((t) => scrollTo(0, t), y); await new Promise((r) => setTimeout(r, 140)); }
const rollen = await page.evaluate(() => Math.round(window.__m.lang));
console.log(JSON.stringify({ ladezeitMs: ladezeit, lcpMs: Math.round(erst.lcp), lcpEl: erst.lcpEl, blockiertBeimLadenMs: Math.round(erst.lang), cls: +erst.cls.toFixed(3), kB: Math.round(summe / 1024), proArtKB: Object.fromEntries(Object.entries(proArt).map(([k, v]) => [k, Math.round(v / 1024)])), dickste: dicke.slice(0, 8), blockiertBeimRollenMs: rollen, ...flaechen }, null, 1));
await browser.close();
process.exit(0);
