// Entfernt am Pirelli-Freisteller die zwei Reste der weißen Wand zwischen Ärmel und Bund (die weißen Streifen am Bund gehören zur Jacke).
// Die Fassung davor liegt in raw/sheets/pirelli-vor-saum.webp. Aufruf: node tools/saum.mjs
import sharp from 'sharp';
import { copyFileSync, existsSync } from 'node:fs';
const DATEI = 'public/img/k/pirelli.webp';
const SICHER = 'raw/sheets/pirelli-vor-saum.webp';
if (!existsSync(SICHER)) copyFileSync(DATEI, SICHER);
const { data, info } = await sharp(SICHER).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const felder = [
  [86, 826, 118, 930],
  [592, 842, 620, 905],
];
let weg = 0;
for (const [x0, y0, x1, y1] of felder)
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) {
      const i = (y * info.width + x) * 4;
      const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
      // Wand: hell und ohne Farbe. Der Stoff ist grau (unter 190), die roten Streifen haben Farbe.
      if (Math.min(r, g, b) > 196 && Math.max(r, g, b) - Math.min(r, g, b) < 26 && data[i + 3] > 0) {
        data[i + 3] = 0;
        weg++;
      }
    }
const roh = sharp(data, { raw: info });
await roh.clone().webp({ quality: 90, alphaQuality: 95 }).toFile(DATEI);
const klein = 520 / Math.max(info.width, info.height);
await roh.clone().resize(Math.round(info.width * klein), Math.round(info.height * klein)).webp({ quality: 86, alphaQuality: 95 }).toFile('public/img/k/pirelli-s.webp');
console.log('Bildpunkte entfernt:', weg);
const m = await sharp(DATEI).metadata();
await sharp(DATEI).extract({ left: 0, top: 720, width: m.width, height: 280 }).flatten({ background: '#f3f3f1' }).toFile(process.argv[2] || 'raw/sheets/pirelli-saum.png');
