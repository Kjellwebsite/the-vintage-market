// Die Kapuzenjacke liegt im Foto um 16° gegen den Uhrzeigersinn gedreht (Schulter- und Saumlinie). Richtet Bild und
// Vorschaubild auf (nur drehen und zuschneiden, nichts erfunden); Originale nach alt/freisteller/*-vor-r14.webp.
// Aufruf: node tools/kapuze-aufrichten.mjs   → public/img/k/kapuze.webp (712 × 964), kapuze-s.webp
import sharp from 'sharp';
import { copyFileSync, existsSync } from 'node:fs';

const K = 'public/img/k';
for (const n of ['kapuze', 'kapuze-s']) {
  const ziel = `alt/freisteller/${n}-vor-r14.webp`;
  if (!existsSync(ziel)) copyFileSync(`${K}/${n}.webp`, ziel);
}
const { data, info } = await sharp('alt/freisteller/kapuze-vor-r14.webp')
  .ensureAlpha()
  .rotate(16, { background: { r: 0, g: 0, b: 0, alpha: 0 } })
  .raw()
  .toBuffer({ resolveWithObject: true });
let [x0, y0, x1, y1] = [Infinity, Infinity, -1, -1];
for (let y = 0; y < info.height; y++)
  for (let x = 0; x < info.width; x++)
    if (data[(y * info.width + x) * 4 + 3] > 24) {
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
const rand = 8;
const links = Math.max(0, x0 - rand);
const oben = Math.max(0, y0 - rand);
const breite = Math.min(info.width, x1 + rand + 1) - links;
const hoehe = Math.min(info.height, y1 + rand + 1) - oben;
const gross = await sharp(data, { raw: info }).extract({ left: links, top: oben, width: breite, height: hoehe }).png().toBuffer();
await sharp(gross).webp({ quality: 90, alphaQuality: 100 }).toFile(`${K}/kapuze.webp`);
await sharp(gross).resize({ height: 520 }).webp({ quality: 88, alphaQuality: 100 }).toFile(`${K}/kapuze-s.webp`);
console.log(`kapuze.webp ${breite} × ${hoehe}`);
