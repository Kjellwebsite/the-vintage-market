// Ganzseiten-Ansicht einer Seite an Desktop (1440) und Handy (390), für den Umbau vom 10.12.2026.
// Rollt erst durch (Bilder laden nach), dann eine Aufnahme; verkleinerte Fassungen zum Ansehen.
// Aufruf: node tools/ansicht.mjs <pfad> <name>   → loop/ansicht/<name>-d.jpg, -m.jpg (+ -d-klein.jpg, -m-klein.jpg)
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';

const [pfad = '/', name = 'start'] = process.argv.slice(2);
const AUS = 'loop/ansicht';
mkdirSync(AUS, { recursive: true });
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
for (const [art, w, h, m] of [['d', 1440, 900, false], ['m', 390, 844, true]]) {
  const s = await b.newPage();
  await s.setViewport({ width: w, height: h, deviceScaleFactor: 1, isMobile: m, hasTouch: m });
  await s.goto(`http://localhost:4932${pfad}${pfad.includes('?') ? '&' : '?'}ruhe`, { waitUntil: 'networkidle0' });
  const hoehe = await s.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < hoehe; y += h * 0.8) {
    await s.evaluate((y) => scrollTo(0, y), y);
    await warte(120);
  }
  await s.evaluate(() => scrollTo(0, 0));
  await warte(800);
  await s.screenshot({ path: `${AUS}/${name}-${art}.jpg`, fullPage: true, quality: 82, type: 'jpeg' });
  const meta = await sharp(`${AUS}/${name}-${art}.jpg`).metadata();
  // zum Ansehen: Desktop auf 720 breit, Handy auf 300 breit, höchstens 7000 hoch
  const breite = art === 'd' ? 720 : 300;
  await sharp(`${AUS}/${name}-${art}.jpg`).resize({ width: breite }).jpeg({ quality: 78 }).toFile(`${AUS}/${name}-${art}-klein.jpg`);
  console.log(`${name}-${art}: ${meta.width}×${meta.height}`);
  await s.close();
}
await b.close();
