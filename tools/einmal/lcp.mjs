// Einmal-Prüfung 19.12.: Wann lädt das Titelbild am gedrosselten Handy, und wann wird es gemalt?
import puppeteer from 'puppeteer-core';
const url = process.argv[2] || 'http://localhost:4931/';
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
const cdp = await page.createCDPSession();
await cdp.send('Network.enable');
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
await page.evaluateOnNewDocument(() => {
  window.__l = [];
  new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__l.push({ t: Math.round(e.startTime), render: Math.round(e.renderTime), load: Math.round(e.loadTime), el: (e.element?.tagName || '') + ' ' + (e.url || '').split('/').pop() }))).observe({ type: 'largest-contentful-paint', buffered: true });
});
await page.goto(url, { waitUntil: 'networkidle0', timeout: 90000 });
await new Promise((r) => setTimeout(r, 1000));
const daten = await page.evaluate(() => ({
  lcp: window.__l,
  fcp: Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0),
  frueh: performance
    .getEntriesByType('resource')
    .filter((r) => r.startTime < 3000)
    .map((r) => `${Math.round(r.startTime)}-${Math.round(r.responseEnd)} ${r.name.split('/').pop()} ${Math.round(r.transferSize / 1024)}kB`),
}));
console.log(JSON.stringify(daten, null, 1));
await browser.close();
