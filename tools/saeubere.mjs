// Säubert die Unterkante eines Freistellers: helle, graue oder beige Pixel unter Saum und Bündchen (Reste des Hintergrunds)
// werden durchsichtig, Schicht für Schicht von unten nach oben, bis eine Farbe des Teils kommt. Nur im unteren Viertel und
// nur, wo darunter nichts mehr ist: Der weiße Streifen am Saum bleibt, denn unter ihm liegt der rote.
// Das Original wandert vorher nach alt/freisteller/. Die kleine Fassung (-s) wird neu aus der großen gerechnet.
// Aufruf: node tools/saeubere.mjs <kennung> [schichten=4]
import sharp from 'sharp';
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
const kennung = process.argv[2];
const schichten = Number(process.argv[3] || 14);
if (!kennung) throw new Error('Aufruf: node tools/saeubere.mjs <kennung> [schichten]');
const gross = `public/img/k/${kennung}.webp`;
const klein = `public/img/k/${kennung}-s.webp`;
mkdirSync('alt/freisteller', { recursive: true });
for (const f of [gross, klein]) if (existsSync(f) && !existsSync(`alt/freisteller/${f.split('/').pop()}`)) copyFileSync(f, `alt/freisteller/${f.split('/').pop()}`);

const quelle = `alt/freisteller/${kennung}.webp`;
const { data, info } = await sharp(quelle).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const { width: B, height: H } = info;
const a = (x, y) => data[(y * B + x) * 4 + 3];
// Rest des Hintergrunds: hell und fast farblos, oder beige (warm, aber nicht rot)
const rest = (i) => {
  const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
  const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const satt = Math.max(r, g, b) - Math.min(r, g, b);
  return (l > 150 && satt < 50) || (l > 105 && r - b > 12 && r - g < 42);
};
let weg = 0;
for (let s = 0; s < schichten; s++) {
  const raus = [];
  for (let y = Math.floor(H * 0.75); y < H; y++)
    for (let x = 1; x < B - 1; x++) {
      const i = (y * B + x) * 4;
      if (data[i + 3] < 40) continue;
      // die unterste Bildzeile zählt, als läge darunter nichts: Reste, die bis an den Rand reichen, gehen mit
      if ((y + 1 >= H || a(x, y + 1) < 40) && rest(i)) raus.push(i);
    }
  for (const i of raus) data[i + 3] = 0;
  weg += raus.length;
}
// Einzelne Reste, die keine Regel trifft, je Teil von Hand benannt (Pixel des Originals: x0, y0, x1, y1, was weg soll)
const FLECKEN = {
  // unter dem linken Bündchen der Bügel, rechts neben dem Bündchen ein weißer Streif vom Hintergrund
  pirelli: [
    [40, 985, 76, 999, 'alles außer rot'],
    [88, 928, 101, 952, 'hell'],
  ],
  // unter dem linken Bündchen der Kapuzenjacke eine kleine braune Spitze vom Untergrund
  kapuze: [[88, 993, 142, 999, 'alles außer rot']],
};
for (const [x0, y0, x1, y1, was] of FLECKEN[kennung] ?? [])
  for (let y = y0; y <= Math.min(y1, H - 1); y++)
    for (let x = x0; x <= Math.min(x1, B - 1); x++) {
      const i = (y * B + x) * 4;
      const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
      const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      if (was === 'hell' ? l > 140 : r - g <= 40) data[i + 3] = 0;
    }
// Die neue Kante weich: Randpixel, die übrig sind, bekommen die halbe Deckkraft, wenn zwei Nachbarn durchsichtig sind
for (let y = Math.floor(H * 0.75); y < H - 1; y++)
  for (let x = 1; x < B - 1; x++) {
    const i = (y * B + x) * 4;
    if (data[i + 3] < 40) continue;
    const frei = [a(x - 1, y), a(x + 1, y), a(x, y - 1), a(x, y + 1)].filter((v) => v < 40).length;
    if (frei >= 2) data[i + 3] = Math.min(data[i + 3], 150);
  }
const neu = sharp(data, { raw: { width: B, height: H, channels: 4 } });
await neu.clone().webp({ quality: 90, alphaQuality: 95 }).toFile(gross);
if (existsSync(`alt/freisteller/${kennung}-s.webp`)) {
  const m = await sharp(`alt/freisteller/${kennung}-s.webp`).metadata();
  await neu.clone().resize({ width: m.width, height: m.height }).webp({ quality: 86, alphaQuality: 92 }).toFile(klein);
}
console.log(`${kennung}: ${weg} Randpixel entfernt (${schichten} Schichten)`);
