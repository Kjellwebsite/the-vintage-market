// Schneller Blick auf eine Seite: Desktop (erste Höhe und ganze Seite) und Handy (ganze Seite) nach raw/sheets/blick-*.png.
// Aufruf: node tools/blick.mjs /teil/pirelli [name] [--gold]
import puppeteer from 'puppeteer-core';
const pfad = process.argv[2] || '/';
const name = process.argv[3] || 'seite';
const gold = process.argv.includes('--gold');
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars'] });
for (const [art, b, h, dpr, handy] of [['d', 1440, 900, 1, false], ['m', 390, 800, 2, true]]) {
  const s = await (await browser.createBrowserContext()).newPage();
  s.on('pageerror', (e) => console.log('FEHLER', String(e)));
  s.on('console', (m) => m.type() === 'error' && console.log('KONSOLE', m.text()));
  await s.setViewport({ width: b, height: h, deviceScaleFactor: dpr, isMobile: handy, hasTouch: handy });
  await s.goto('http://localhost:4932' + pfad, { waitUntil: 'networkidle2' });
  if (gold) {
    await s.evaluate(() => fetch('/api/entwurf', { method: 'POST', headers: { 'content-type': 'application/json', 'x-tvm': '1' }, body: JSON.stringify({ kaeufe: 5 }) }));
    await s.goto('http://localhost:4932' + pfad, { waitUntil: 'networkidle2' });
  }
  await s.evaluate(() => document.fonts.ready);
  await new Promise((r) => setTimeout(r, 700));
  const ueber = await s.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (ueber > 0) console.log(art, 'seitlicher Überstand', ueber);
  if (art === 'd') await s.screenshot({ path: `raw/sheets/blick-${name}-d1.png` });
  await s.screenshot({ path: `raw/sheets/blick-${name}-${art}.png`, fullPage: true });
  if (gold) await s.evaluate(() => fetch('/api/entwurf', { method: 'POST', headers: { 'content-type': 'application/json', 'x-tvm': '1' }, body: JSON.stringify({ kaeufe: null }) }));
  await s.close();
}
await browser.close();
console.log('raw/sheets/blick-' + name + '-{d1,d,m}.png');
