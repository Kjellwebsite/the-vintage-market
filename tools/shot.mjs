// Kopflose Aufnahmen je Abschnitt. node tools/shot.mjs <name> <breite> <höhe> [dpr]
import puppeteer from 'puppeteer-core'; import fs from 'node:fs';
const [name = 'desk', w = '1440', h = '900', dpr = '1'] = process.argv.slice(2);
const dir = `loop/aufnahmen/${name}`; fs.mkdirSync(dir, { recursive: true });
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--hide-scrollbars', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();
await page.setViewport({ width: +w, height: +h, deviceScaleFactor: +dpr, isMobile: +w < 700, hasTouch: +w < 700 });
const fehler = [];
page.on('console', (m) => m.type() === 'error' && fehler.push(m.text()));
page.on('pageerror', (e) => fehler.push(String(e)));
await page.goto('http://localhost:4932/', { waitUntil: 'networkidle0' });
await new Promise((r) => setTimeout(r, 1800));
const ziele = ['body', '#titel', '#drop', '#kategorien', '#geprueft', '#stimmen', '.feed', '#rang', '#alarm', '#fragen', '.fuss'];
let i = 0;
for (const z of ziele) {
  const y = await page.evaluate((s) => { const e = document.querySelector(s); return e ? e.getBoundingClientRect().top + scrollY : -1; }, z);
  if (y < 0) continue;
  // schrittweise hinrollen, damit Scroll-Auftritte auslösen
  const von = await page.evaluate(() => scrollY);
  for (let k = 1; k <= 6; k++) { await page.evaluate((t) => scrollTo(0, t), von + ((Math.max(0, y - (z === '#titel' || z === 'body' ? 0 : 52)) - von) * k) / 6); await new Promise((r) => setTimeout(r, 120)); }
  await new Promise((r) => setTimeout(r, 1300));
  await page.screenshot({ path: `${dir}/${String(++i).padStart(2, '0')}${z.replace(/[#.]/, '-').replace('body', '-oben')}.png` });
}
const mass = await page.evaluate(() => ({ hoehe: document.documentElement.scrollHeight, breit: document.documentElement.scrollWidth, fenster: innerWidth, schrift: [...new Set([...document.querySelectorAll('h1,h2,p,a,button,span,b')].map((e) => getComputedStyle(e).fontFamily.split(',')[0]))], geladen: [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family) }));
console.log(JSON.stringify({ name, ...mass, fehler }));
await browser.close();
