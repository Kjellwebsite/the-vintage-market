// Aufnahmen der Tasche: leer und mit einem Teil, Desktop und Handy. Legt pirelli hinein und nimmt es am Ende wieder heraus.
// Aufruf: node tools/taschenblick.mjs [teil]   → raw/sheets/tasche-*.png
import puppeteer from 'puppeteer-core';
const B = 'http://localhost:4932';
const TEIL = process.argv[2] || 'pirelli'; // ein Teil, das gerade frei ist und Maße hat
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--hide-scrollbars'] });
const fehler = [];
async function seite(art) {
  const s = await browser.newPage();
  const handy = art === 'm';
  await s.setViewport(handy ? { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { width: 1440, height: 900, deviceScaleFactor: 1 });
  s.on('pageerror', (e) => fehler.push(`${art}: ${e}`));
  s.on('console', (m) => m.type() === 'error' && !/404|favicon/.test(m.text()) && fehler.push(`${art}: ${m.text()}`));
  return s;
}
const post = (s, pfad, daten) => s.evaluate((p, d) => fetch(`/api/${p}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-tvm': '1' }, body: JSON.stringify(d) }).then((r) => r.status), pfad, daten);
for (const art of ['d', 'm']) {
  const s = await seite(art);
  await s.goto(`${B}/teil/${TEIL}?ruhe`, { waitUntil: 'networkidle0' });
  await warte(800);
  await s.click('#tasche-auf');
  await warte(900);
  await s.mouse.move(5, 5);
  await warte(300);
  await s.screenshot({ path: `raw/sheets/tasche-${art}-leer.png` });
  await s.click('#tasche-zu');
  await warte(600);
  console.log(art, 'hinein', await post(s, 'tasche', { id: TEIL }));
  await s.goto(`${B}/teil/${TEIL}?ruhe`, { waitUntil: 'networkidle0' });
  await warte(800);
  await s.click('#tasche-auf');
  await warte(1100);
  await s.mouse.move(5, 5); // der Zeiger steht sonst über „Schließen“ und färbt ihn
  await warte(300);
  await s.screenshot({ path: `raw/sheets/tasche-${art}-voll.png` });
  console.log(art, 'heraus', await post(s, 'tasche/weg', { id: TEIL }));
  await s.close();
}
await browser.close();
console.log(fehler.length ? fehler.join('\n') : 'keine Fehler in der Konsole');
