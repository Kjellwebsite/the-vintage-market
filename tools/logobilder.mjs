// Rendert die Standbilder des 3D-Logos aus derselben Szene wie auf der Seite: breites Bild für Fuß und Anmeldung,
// App-Symbole, Vorschaubild für geteilte Links. Das Favicon (64 px) ist bewusst flach: In der Größe trägt Chrom nicht.
// Der Dev-Server muss laufen. Aufruf: node tools/logobilder.mjs
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';
import { KONTUREN, RAHMEN } from '../src/logo-form.ts';

mkdirSync('public/logo', { recursive: true });
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars'] });
const s = await browser.newPage();
// Haltung wie die lebende Fassung in Ruhe: gerade von vorn, das Licht am Anfang seines Wegs
async function render(b, h, { winkel = 0, neigung = 0, licht = 0, fuellung = 0.7, zeichen = false } = {}) {
  await s.setViewport({ width: b, height: h, deviceScaleFactor: 2 });
  await s.goto(`http://localhost:4932/logo-probe.html?winkel=${winkel}&neigung=${neigung}&licht=${licht}&fuellung=${fuellung}${zeichen ? '&zeichen' : ''}`, { waitUntil: 'networkidle0' });
  await s.waitForFunction(() => window.fertig === true);
  await new Promise((r) => setTimeout(r, 300));
  return sharp(await s.screenshot({ omitBackground: true })).resize({ width: b * 2, height: h * 2, fit: 'cover', position: 'top' }).png().toBuffer();
}
const NACHT = '#0a0a0c';

// 1. Breit: die Plakette, außen durchsichtig. Liegt im Fuß der Unterseiten und in der Owner-Anmeldung auf Schwarz
const breit = await render(1000, 292);
await sharp(breit).webp({ quality: 90, alphaQuality: 92 }).toFile('public/logo/tvm-breit.webp');
await sharp(breit).resize({ width: 1000 }).webp({ quality: 88, alphaQuality: 90 }).toFile('public/logo/tvm-breit-s.webp');

// 2. App-Symbole: volles Quadrat ohne eigene Rundung (die legt das Gerät darüber). Nur die Buchstaben auf Lack, ohne
// Schiene: Mit Schiene und Rand blieben für die Buchstaben 13 % der Höhe, so sind es 17 %.
const quadrat = await render(512, 512, { fuellung: 0.985, zeichen: true });
for (const gr of [512, 180]) await sharp(quadrat).resize({ width: gr, height: gr }).flatten({ background: NACHT }).png({ compressionLevel: 9 }).toFile(`public/logo/tvm-${gr}.png`);

// 3. Favicon: die Wortmarke flach in Weiß auf Schwarz, aus denselben Umrissen
{
  const gr = 64;
  const b = RAHMEN.x1 - RAHMEN.x0;
  const h = RAHMEN.y1 - RAHMEN.y0;
  const m = (gr * 0.86) / b;
  const x0 = (gr - b * m) / 2;
  const y0 = (gr - h * m) / 2;
  const pfad = KONTUREN.map((k) => k.map((p, i) => `${i ? 'L' : 'M'}${(x0 + (p[1] - RAHMEN.x0) * m).toFixed(2)} ${(y0 + (RAHMEN.y1 - p[2]) * m).toFixed(2)}`).join('') + 'Z').join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${gr * 4}" height="${gr * 4}" viewBox="0 0 ${gr} ${gr}"><rect width="${gr}" height="${gr}" rx="${gr * 0.22}" fill="${NACHT}"/><path d="${pfad}" fill="#fff"/></svg>`;
  await sharp(Buffer.from(svg)).resize(gr, gr).png({ compressionLevel: 9 }).toFile('public/logo/tvm-64.png');
}

// 4. Vorschaubild für geteilte Links (1200 × 630)
const gross = await render(1200, 630, { fuellung: 0.7 });
await sharp(gross).flatten({ background: NACHT }).resize({ width: 1200 }).jpeg({ quality: 90 }).toFile('public/logo/tvm-teilen.jpg');
await browser.close();

// Bogen zur Ansicht
const kacheln = [
  { input: await sharp('public/logo/tvm-teilen.jpg').resize({ height: 400 }).toBuffer(), left: 0, top: 0 },
  { input: await sharp('public/logo/tvm-512.png').resize({ height: 400 }).toBuffer(), left: 772, top: 0 },
  { input: await sharp('public/logo/tvm-64.png').toBuffer(), left: 1184, top: 0 },
  { input: await sharp('public/logo/tvm-64.png').resize({ width: 32 }).toBuffer(), left: 1184, top: 76 },
  { input: await sharp({ create: { width: 1000, height: 292, channels: 3, background: NACHT } }).composite([{ input: await sharp('public/logo/tvm-breit-s.webp').toBuffer() }]).png().toBuffer(), left: 0, top: 410 },
];
await sharp({ create: { width: 1260, height: 712, channels: 3, background: '#ffffff' } }).composite(kacheln).jpeg({ quality: 88 }).toFile('raw/sheets/logo-bilder.jpg');
console.log('fertig: public/logo/, Bogen raw/sheets/logo-bilder.jpg');
