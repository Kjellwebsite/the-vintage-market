// Schlussaufnahmen: Fuß mit lebendem 3D-Logo (Desktop und Handy), Fuß einer Unterseite, Owner-Anmeldung und Übersicht.
// Aufruf: node tools/schluss.mjs
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
import { mkdirSync, readFileSync } from 'node:fs';
const B = 'http://localhost:4932';
mkdirSync('loop/aufnahmen/schluss', { recursive: true });
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
const env = Object.fromEntries(readFileSync('server/.env', 'utf8').split('\n').filter((z) => z.includes('=')).map((z) => [z.slice(0, z.indexOf('=')), z.slice(z.indexOf('=') + 1)]));
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars'] });
const fehler = [];
const bilder = [];
async function seite(b, h, dpr, handy) {
  // eigener Kontext je Gerät: sonst ist das Handy im Dashboard schon angemeldet
  const s = await (await browser.createBrowserContext()).newPage();
  s.on('console', (m) => m.type() === 'error' && !/status of 401/.test(m.text()) && fehler.push(m.text()));
  s.on('pageerror', (e) => fehler.push(String(e)));
  await s.setViewport({ width: b, height: h, deviceScaleFactor: dpr, isMobile: handy, hasTouch: handy });
  return s;
}
const nimm = async (s, name) => {
  const f = `loop/aufnahmen/schluss/${name}.png`;
  await s.screenshot({ path: f });
  bilder.push(f);
};
for (const [art, b, h, dpr, handy] of [['d', 1440, 900, 1, false], ['m', 390, 800, 2, true]]) {
  const s = await seite(b, h, dpr, handy);
  await s.goto(`${B}/`, { waitUntil: 'networkidle2' });
  await s.waitForSelector('.stueck');
  await s.evaluate(() => document.querySelector('.fuss').scrollIntoView({ block: 'end' }));
  await s.waitForSelector('#fuss-logo.lebt', { timeout: 20000 });
  await warte(900);
  await nimm(s, `${art}-fuss-dreht`); // mitten in der Drehung
  await warte(2600);
  await nimm(s, `${art}-fuss`);
  const bps = await s.evaluate(() => new Promise((ok) => { let n = 0; const t0 = performance.now(); const f = () => { n++; performance.now() - t0 < 1000 ? requestAnimationFrame(f) : ok(n); }; requestAnimationFrame(f); }));
  console.log(art, 'Bilder je Sekunde mit Logo im Bild:', bps);
  await s.goto(`${B}/konto/`, { waitUntil: 'networkidle2' });
  await s.waitForSelector('.anmelden');
  await s.evaluate(() => document.querySelector('.fuss').scrollIntoView({ block: 'end' }));
  await warte(500);
  await nimm(s, `${art}-fuss-unterseite`);
  await s.goto(`${B}/owner/`, { waitUntil: 'networkidle2' });
  await s.waitForSelector('#anmelden');
  await nimm(s, `${art}-owner-anmeldung`);
  await s.type('input[name="passwort"]', env.OWNER_PASSWORT);
  await s.evaluate(() => document.querySelector('#anmelden button').click());
  await s.waitForSelector('.kennzahlen', { timeout: 8000 }).catch(async () => console.log('Anmeldung hängt:', await s.evaluate(() => document.querySelector('.fehlertext')?.textContent + ' | ' + document.body.innerText.slice(0, 200))));
  await warte(500);
  await nimm(s, `${art}-owner`);
  await s.close();
}
await browser.close();
for (const art of ['d', 'm']) {
  const H = art === 'd' ? 520 : 760;
  const teile = [];
  let x = 0;
  for (const f of bilder.filter((q) => q.includes(`/${art}-`))) {
    const buf = await sharp(f).resize({ height: H }).toBuffer();
    teile.push({ input: buf, left: x, top: 0 });
    x += (await sharp(buf).metadata()).width + 8;
  }
  await sharp({ create: { width: x, height: H, channels: 3, background: '#888888' } }).composite(teile).jpeg({ quality: 86 }).toFile(`raw/sheets/schluss-${art}.jpg`);
}
console.log(fehler.length ? `Fehler:\n${fehler.join('\n')}` : 'Keine Fehler.');
