// Aufnahmen der edlen Fassung (15.12.): Desktop und Handy, Bildschirm für Bildschirm, mit Fehlern aus der Konsole.
// Aufruf: node tools/edelblick.mjs [pfad] [kurzname]
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';
const [PFAD = '/', NAME = 'start'] = process.argv.slice(2);
const AUS = `loop/edel/${NAME}`;
mkdirSync(AUS, { recursive: true });
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars'] });
for (const [kurz, w, h, dpr, handy] of [['d', 1440, 900, 1, false], ['m', 390, 844, 2, true]]) {
  const p = await browser.newPage();
  const fehler = [];
  p.on('console', (m) => m.type() === 'error' && fehler.push(m.text()));
  p.on('pageerror', (e) => fehler.push(String(e)));
  await p.setViewport({ width: w, height: h, deviceScaleFactor: dpr, isMobile: handy, hasTouch: handy });
  await p.goto(`${process.env.BASIS ?? 'http://localhost:4932'}${PFAD}`, { waitUntil: 'networkidle0' });
  await p.evaluate(() => document.fonts.ready);
  const dreht = await p.waitForSelector('.logo.dreht', { timeout: 15000 }).then(() => true, () => false);
  await warte(900);
  const hoch = await p.evaluate(() => document.documentElement.scrollHeight);
  const bilder = [];
  for (let y = 0, i = 0; y < hoch && i < 16; y += h, i++) {
    await p.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), y);
    await warte(Number(process.env.WARTE ?? 700));
    const datei = `${AUS}/${kurz}-${String(i).padStart(2, '0')}.jpg`;
    await p.screenshot({ path: datei, quality: 82 });
    bilder.push(datei);
  }
  // Bogen
  const B = handy ? 300 : 480, H = Math.round((B * h) / w), cols = handy ? 8 : 4;
  const kacheln = await Promise.all(bilder.map((f) => sharp(f).resize(B, H).toBuffer()));
  await sharp({ create: { width: B * cols + 6 * (cols - 1), height: (H + 6) * Math.ceil(kacheln.length / cols), channels: 3, background: '#f0f' } })
    .composite(kacheln.map((input, i) => ({ input, left: (i % cols) * (B + 6), top: Math.floor(i / cols) * (H + 6) })))
    .jpeg({ quality: 80 }).toFile(`${AUS}-${kurz}-bogen.jpg`);
  console.log(kurz, 'Höhe', hoch, 'Logo dreht:', dreht, 'Fehler:', fehler.length ? fehler.slice(0, 5) : 'keine');
  await p.close();
}
await browser.close();
