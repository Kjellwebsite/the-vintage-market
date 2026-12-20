// Prüft die veröffentlichte Seite: Fehler in der Konsole, Film läuft, Aufnahme von Titel an Desktop und Handy.
// Aufruf: node tools/live.mjs [url]
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';

const URL_ = process.argv[2] || 'https://the-vintage-market-entwurf.vercel.app/';
mkdirSync('loop/aufnahmen/live', { recursive: true });
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--autoplay-policy=no-user-gesture-required'] });
const bilder = [];
for (const [kurz, b, h, dpr, handy] of [['d', 1440, 900, 1, false], ['m', 390, 800, 2, true]]) {
  const s = await browser.newPage();
  const fehler = [];
  s.on('console', (m) => m.type() === 'error' && fehler.push(m.text()));
  s.on('pageerror', (e) => fehler.push(String(e)));
  s.on('requestfailed', (r) => fehler.push(`fehlgeschlagen: ${r.url()}`));
  await s.setViewport({ width: b, height: h, deviceScaleFactor: dpr, isMobile: handy, hasTouch: handy });
  await s.goto(URL_, { waitUntil: 'networkidle2', timeout: 90000 });
  await s.evaluate(() => document.fonts.ready);
  await warte(4000);
  const stand = await s.evaluate(() => {
    const v = document.querySelector('#titel-video');
    return { film: v.currentTime > 0, breite: v.videoWidth, teile: document.querySelectorAll('.stueck').length, ueberstand: document.documentElement.scrollWidth - innerWidth };
  });
  console.log(kurz, JSON.stringify(stand), 'Fehler:', fehler.length ? fehler : 'keine');
  const datei = `loop/aufnahmen/live/${kurz}-titel.png`;
  await s.screenshot({ path: datei });
  bilder.push(datei);
  await s.close();
}
await browser.close();
const H = 760;
const teile = [];
let x = 0;
for (const f of bilder) {
  const buf = await sharp(f).resize({ height: H }).toBuffer();
  const m = await sharp(buf).metadata();
  teile.push({ input: buf, left: x, top: 0 });
  x += m.width + 8;
}
await sharp({ create: { width: x, height: H, channels: 3, background: '#777777' } }).composite(teile).jpeg({ quality: 86 }).toFile('raw/sheets/live.jpg');
