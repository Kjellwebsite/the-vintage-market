// Nimmt den Rang-Abschnitt in allen drei Rängen auf, echte GPU. node tools/rangshot.mjs <ordner>
import puppeteer from 'puppeteer-core'; import fs from 'node:fs';
const dir = process.argv[2] || 'loop/aufnahmen/rang'; fs.mkdirSync(dir, { recursive: true });
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--hide-scrollbars', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
const erg = {};
for (const [name, w, h, dpr] of [['desk', 1440, 900, 1], ['handy', 390, 844, 2]]) {
  const page = await browser.newPage();
  const fehler = [];
  page.on('pageerror', (e) => fehler.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && fehler.push(m.text()));
  await page.setViewport({ width: w, height: h, deviceScaleFactor: dpr, isMobile: w < 700, hasTouch: w < 700 });
  await page.goto('http://localhost:4932/', { waitUntil: 'networkidle0' });
  await page.evaluate(() => { localStorage.clear(); });
  await page.reload({ waitUntil: 'networkidle0' });
  for (let i = 0; i < 4; i++) { await page.evaluate(() => scrollTo(0, document.querySelector('#rang').getBoundingClientRect().top + scrollY - 52)); await warte(900); }
  await warte(1500);
  for (const k of [0, 2, 5]) {
    const jetzt = await page.evaluate(() => Number(document.querySelector('#kauf-zahl').textContent));
    for (let i = jetzt; i < k; i++) { await page.evaluate(() => document.querySelector('#kauf-plus').click()); }
    await warte(2200);
    await page.screenshot({ path: `${dir}/${name}-${k}.png` });
    erg[`${name}-${k}`] = await page.evaluate(() => ({ stand: document.querySelector('#rang-stand').textContent, kopf: document.querySelector('#kopf-rang')?.textContent, drei: window.__rang3d, mit3d: document.querySelector('#rang-raster').className, preis1: document.querySelector('[data-preis]').textContent, wann: document.querySelector('#alarm-wann').textContent, halteSichtbar: [...document.querySelectorAll('[data-halte]')].filter((b) => !b.hidden).length, breit: document.documentElement.scrollWidth - innerWidth }));
  }
  erg[name + '-fehler'] = fehler;
  await page.close();
}
console.log(JSON.stringify(erg, null, 1));
await browser.close();
