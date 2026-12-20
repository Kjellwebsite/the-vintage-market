// Findet am Handy Elemente, die breiter als 390 px liegen. node tools/ueber.mjs
import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
await page.goto('http://localhost:4932/?ruhe', { waitUntil: 'networkidle0' });
await new Promise((r) => setTimeout(r, 800));
console.log(await page.evaluate(() => {
  const aus = [];
  for (const e of document.querySelectorAll('body *')) {
    const r = e.getBoundingClientRect();
    if (!r.width || r.right <= 391) continue;
    if (e.closest('.band, .zug, .kats-reihe, .marken, .pruef-liste, .tasche, .menue, .titel-bilder')) continue;
    aus.push(`${e.tagName}.${String(e.className).slice(0, 30)} r=${Math.round(r.right)} w=${Math.round(r.width)}`);
  }
  return JSON.stringify({ fenster: innerWidth, seite: document.documentElement.scrollWidth, aus: aus.slice(0, 14) }, null, 1);
}));
await browser.close();
