// Bogen für Runde 3: Titel, Kategorien und Alarm an Desktop und Handy. Aufruf: node tools/runde3.mjs
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';
const AUS = 'loop/aufnahmen/runde3';
mkdirSync(AUS, { recursive: true });
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--autoplay-policy=no-user-gesture-required'] });
const bilder = { d: [], m: [] };
for (const [kurz, b, h, dpr, handy] of [['d', 1440, 900, 1, false], ['m', 390, 780, 2, true]]) {
  const s = await browser.newPage();
  await s.setViewport({ width: b, height: h, deviceScaleFactor: dpr, isMobile: handy, hasTouch: handy });
  await s.goto('http://localhost:4932/', { waitUntil: 'networkidle2' });
  await s.evaluate(() => localStorage.clear());
  await s.evaluate(() => document.fonts.ready);
  await warte(3500);
  const knips = async (n) => { await s.screenshot({ path: `${AUS}/${kurz}-${n}.png` }); bilder[kurz].push(`${AUS}/${kurz}-${n}.png`); };
  const zu = async (a, v = 0) => { for (let i = 0; i < 3; i++) { await s.evaluate((a, v) => scrollTo(0, document.querySelector(a).getBoundingClientRect().top + scrollY + v), a, v); await warte(450); } await warte(900); };
  await knips('1-titel');
  console.log(kurz, 'Film läuft:', await s.evaluate(() => { const v = document.querySelector('#titel-video'); return [v.currentTime > 0, v.videoWidth]; }));
  await zu('#drop', -64);
  await knips('2-drop');
  await zu('#kategorien', -64);
  await knips('3-kats');
  await zu('#alarm', -64);
  await knips('4-alarm');
  await s.close();
}
await browser.close();
const teile = []; let x = 0; const H = 760;
for (const f of [...bilder.d, ...bilder.m]) { const buf = await sharp(f).resize({ height: H }).toBuffer(); const m = await sharp(buf).metadata(); teile.push({ input: buf, left: x, top: 0 }); x += m.width + 8; }
await sharp({ create: { width: x, height: H, channels: 3, background: '#777777' } }).composite(teile).jpeg({ quality: 84 }).toFile('raw/sheets/runde3.jpg');
