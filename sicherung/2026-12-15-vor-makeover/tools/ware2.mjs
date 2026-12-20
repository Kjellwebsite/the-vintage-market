// Webbilder für Kjells zweite Fotoreihe (12.12.2026): Freisteller groß (lange Kante bis 2000) und klein (832),
// das unbearbeitete Foto und zwei Nahaufnahmen. Echte Bildpunkte, nur ausgeschnitten, nichts erfunden.
// Vorher: tools/frei2.py und tools/frei2-nach.py. Aufruf: node tools/ware2.mjs
import sharp from 'sharp';
import { writeFileSync } from 'node:fs';
const AUS = 'public/img/k';
// [kennung, Rohfoto, Rohtext, [[x, y, Kante, Text], …]] – Nahaufnahmen in Pixeln des Rohfotos
const teile = [
  ['prada-weiss', 10, 'Unbearbeitetes Foto: die Jacke vor hellem Grund', [[765, 485, 240, 'Prada-Dreieck am Ärmel'], [500, 400, 380, 'Kapuze und Reißverschluss']]],
  ['prada-pelz', 11, 'Unbearbeitetes Foto: die Jacke vor hellem Grund', [[845, 440, 260, 'Prada-Dreieck am Ärmel'], [560, 250, 470, 'Kapuze mit Pelzbesatz']]],
  ['ysl-strick', 12, 'Unbearbeitetes Foto: der Pullover liegend', [[495, 640, 440, 'Eingestricktes YSL-Logo'], [395, 385, 250, 'Kragen mit Etikett']]],
  ['cp-hoodie', 13, 'Unbearbeitetes Foto: der Hoodie auf Beton', [[918, 950, 280, 'C.P.-Company-Schriftzug'], [505, 800, 380, 'Etikett hängt noch dran']]],
  ['cp-zip', 14, 'Unbearbeitetes Foto: die Jacke auf Beton', [[1355, 905, 300, 'Linse am Ärmel'], [930, 480, 320, 'Kragen mit Etikett']]],
  ['stone-parka', 15, 'Unbearbeitetes Foto: der Parka auf Beton', [[1135, 1055, 300, 'Kompass-Badge am Ärmel'], [860, 560, 520, 'Kapuze und Knopfleiste']]],
  ['stone-polo', 16, 'Unbearbeitetes Foto: das Polo auf Beton', [[848, 690, 300, 'Badge auf der Brust'], [575, 620, 420, 'Kragen mit Etikett']]],
  ['cp-strick', 17, 'Unbearbeitetes Foto: der Hoodie auf hellem Fell', [[1360, 965, 300, 'Linse am Ärmel'], [700, 380, 520, 'Kapuze mit Kordel']]],
  ['prada-fleece', 18, 'Unbearbeitetes Foto: die Jacke auf dem Bett', [[305, 1450, 340, 'Rotes Linea-Rossa-Etikett'], [1000, 260, 440, 'Kragen und Reißverschluss']]],
];
const aus = {};
for (const [k, nr, rohText, d] of teile) {
  const datei = `raw/kjell/${nr}.webp`;
  const meta = await sharp(datei).metadata();
  const knapp = await sharp(`work/k2/${k}.png`).trim({ threshold: 1 }).toBuffer({ resolveWithObject: true });
  const lang = Math.max(knapp.info.width, knapp.info.height);
  const m = Math.min(1, 2000 / lang);
  const gross = await sharp(knapp.data).resize(Math.round(knapp.info.width * m), Math.round(knapp.info.height * m), { kernel: 'lanczos3' }).sharpen({ sigma: 0.6, m1: 0.3, m2: 0.8 }).webp({ quality: 88, alphaQuality: 92, effort: 6 }).toFile(`${AUS}/${k}.webp`);
  const s = 832 / lang;
  await sharp(knapp.data).resize(Math.round(knapp.info.width * s), Math.round(knapp.info.height * s)).webp({ quality: 84, alphaQuality: 92, effort: 6 }).toFile(`${AUS}/${k}-s.webp`);
  const r = await sharp(datei).resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true }).webp({ quality: 82, effort: 6 }).toFile(`${AUS}/${k}-roh.webp`);
  const fotos = [{ bild: `/img/k/${k}-roh.webp`, b: r.width, h: r.height, text: rohText }];
  for (const [i, [cx, cy, gr, text]] of d.entries()) {
    const left = Math.max(0, Math.min(meta.width - gr, Math.round(cx - gr / 2)));
    const top = Math.max(0, Math.min(meta.height - gr, Math.round(cy - gr / 2)));
    const f = await sharp(datei).extract({ left, top, width: gr, height: gr }).resize({ width: 640, height: 640, kernel: 'lanczos3' }).webp({ quality: 84, effort: 6 }).toFile(`${AUS}/${k}-d${i + 1}.webp`);
    fotos.push({ bild: `/img/k/${k}-d${i + 1}.webp`, b: f.width, h: f.height, text });
  }
  aus[k] = { b: gross.width, h: gross.height, fotos };
}
writeFileSync('work/k2/ware2.json', JSON.stringify(aus, null, 1));
// Stimmungsbild: Foto 9 (Jacke und Schuhe in der Hand) unverändert, nur verkleinert
await sharp('raw/kjell/9.webp').resize({ width: 1500 }).webp({ quality: 82, effort: 6 }).toFile('public/img/stimmung-9.webp');
await sharp('raw/kjell/9.webp').resize({ width: 760 }).webp({ quality: 80, effort: 6 }).toFile('public/img/stimmung-9-s.webp');
// Bogen der Nahaufnahmen zur Sichtprüfung
const kacheln = [];
let x = 0;
for (const [k] of teile) for (const f of [`${k}-d1.webp`, `${k}-d2.webp`]) {
  kacheln.push({ input: await sharp(`${AUS}/${f}`).resize(200, 200).toBuffer(), left: x, top: 0 });
  x += 204;
}
await sharp({ create: { width: x, height: 200, channels: 3, background: '#000' } }).composite(kacheln).jpeg({ quality: 82 }).toFile('raw/sheets/ware2-nah.jpg');
console.log(Object.fromEntries(Object.entries(aus).map(([k, v]) => [k, [v.b, v.h]])));
