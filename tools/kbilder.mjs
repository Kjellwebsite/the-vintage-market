// Web-Fassungen der Freisteller: beschneiden, leicht hochrechnen, als WebP mit Alpha schreiben.
// Aufruf: node tools/kbilder.mjs
import sharp from 'sharp';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';

const EIN = 'work/k2';
const AUS = 'public/img/k';
mkdirSync(AUS, { recursive: true });
const liste = {};
for (const f of readdirSync(EIN).filter((f) => f.endsWith('.png'))) {
  const name = f.replace('.png', '');
  const knapp = await sharp(`${EIN}/${f}`).trim({ threshold: 8 }).png().toBuffer();
  const m = await sharp(knapp).metadata();
  // Quellen sind nur 736 px breit: maßvoll hochrechnen, mehr holt keine Schärfe
  const gross = Math.round(Math.min(1000, Math.max(m.width, m.height) * 1.6));
  const fit = { width: gross, height: gross, fit: 'inside', kernel: 'lanczos3' };
  const a = await sharp(knapp).resize(fit).sharpen({ sigma: 0.7, m1: 0.6, m2: 1.4 }).webp({ quality: 84, alphaQuality: 90, effort: 6 }).toFile(`${AUS}/${name}.webp`);
  const b = await sharp(knapp).resize({ width: 520, height: 520, fit: 'inside' }).webp({ quality: 80, alphaQuality: 88, effort: 6 }).toFile(`${AUS}/${name}-s.webp`);
  liste[name] = { b: a.width, h: a.height, kb: Math.round(a.size / 1024), kbKlein: Math.round(b.size / 1024) };
}
writeFileSync('work/k2/masse.json', JSON.stringify(liste, null, 1));
console.log(liste);

// Kontaktbogen auf Weiß zur Sichtprüfung
const namen = Object.keys(liste);
const teile = await Promise.all(
  namen.map(async (n, i) => ({ input: await sharp(`${AUS}/${n}.webp`).resize({ width: 330, height: 420, fit: 'inside' }).toBuffer(), left: 15 + i * 350, top: 20 })),
);
await sharp({ create: { width: namen.length * 350, height: 460, channels: 3, background: '#ffffff' } }).composite(teile).jpeg({ quality: 88 }).toFile('raw/sheets/k2.jpg');
