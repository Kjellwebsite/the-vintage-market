// Standbilder des 3D-Logos für den Titel (13.12.2026, Kjell: Titel = 3D-Logo, Wortmarke in Chrom).
// Dieselbe Szene und Haltung wie der Anfang der lebenden Fassung: Das Bild steht, bis three.js geladen ist, dann blendet die
// Leinwand darüber. Aufruf: node tools/titellogo.mjs (Dev-Server muss laufen)
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
export const TITEL = { d: { fuellung: 0.54, oben: 0.08 }, m: { fuellung: 0.84, oben: 0.11 } };
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars'] });
const s = await b.newPage();
for (const [art, w, h, dpr, datei] of [
  ['d', 1440, 810, 1.5, 'public/logo/tvm-3d-titel.webp'],
  ['m', 390, 760, 2, 'public/logo/tvm-3d-titel-m.webp'],
]) {
  const { fuellung, oben } = TITEL[art];
  await s.setViewport({ width: w, height: h, deviceScaleFactor: dpr });
  await s.goto(`http://localhost:4932/logo-probe.html?wort&zeichen&koerper&fuellung=${fuellung}&oben=${oben}&licht=0`, { waitUntil: 'networkidle0' });
  await s.waitForFunction(() => window.fertig === true, { timeout: 60000 });
  await new Promise((r) => setTimeout(r, 300));
  await sharp(await s.screenshot()).webp({ quality: 82 }).toFile(datei);
  const m = await sharp(datei).metadata();
  console.log(datei, m.width, m.height);
}
// Vorschaubild für geteilte Links: dasselbe Chrom-Zeichen, 1200 × 630
await s.setViewport({ width: 1200, height: 630, deviceScaleFactor: 1 });
await s.goto('http://localhost:4932/logo-probe.html?wort&zeichen&koerper&fuellung=0.62&licht=0', { waitUntil: 'networkidle0' });
await s.waitForFunction(() => window.fertig === true, { timeout: 60000 });
await new Promise((r) => setTimeout(r, 300));
await sharp(await s.screenshot()).jpeg({ quality: 88 }).toFile('public/logo/tvm-teilen.jpg');
console.log('public/logo/tvm-teilen.jpg');
await b.close();
