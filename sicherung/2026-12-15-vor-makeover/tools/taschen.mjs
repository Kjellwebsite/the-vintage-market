// Bilder für die zwei Taschen aus Kjells Fotos 7 und 8 (08.12.2026): Freisteller groß und klein, das unbearbeitete Foto und
// zwei Nahaufnahmen. Wie tools/kfotos.mjs: echte Bildpunkte, nur ausgeschnitten und maßvoll hochgerechnet, nichts erfunden.
// Vorher freistellen (rembg, siehe tools/frei.py); für Foto 7 bleibt nur das größte Stück (work/k/7c.png).
// Aufruf: node tools/taschen.mjs
import sharp from 'sharp';
const AUS = 'public/img/k';
const teile = [
  { k: 'neverfull', frei: 'work/k/7c.png', datei: 'raw/kjell/7.webp', rohText: 'Unbearbeitetes Foto: die Tasche in ihrer Box, dahinter die Tüte', d: [[230, 500, 340, 'Henkel aus hellem Leder und gestreiftes Futter'], [436, 756, 330, 'Monogram-Canvas']] },
  { k: 'lv-set', frei: 'work/k/8.png', datei: 'raw/kjell/8.webp', rohText: 'Unbearbeitetes Foto: alle drei Taschen gestapelt', d: [[385, 560, 340, 'Oben: Henkel und Lederecken'], [400, 985, 340, 'Unten: Adressanhänger und Schulterriemen']] },
];
const aus = {};
for (const t of teile) {
  const meta = await sharp(t.datei).metadata();
  // Freisteller: auf den Inhalt beschneiden, längste Seite 1000 px
  const knapp = await sharp(t.frei).trim({ threshold: 1 }).toBuffer({ resolveWithObject: true });
  const m = 1000 / Math.max(knapp.info.width, knapp.info.height);
  const gross = await sharp(knapp.data).resize(Math.round(knapp.info.width * m), Math.round(knapp.info.height * m), { kernel: 'lanczos3' }).sharpen({ sigma: 0.7, m1: 0.4, m2: 1.0 }).webp({ quality: 90, alphaQuality: 95, effort: 6 }).toFile(`${AUS}/${t.k}.webp`);
  const k = 520 / Math.max(knapp.info.width, knapp.info.height);
  await sharp(knapp.data).resize(Math.round(knapp.info.width * k), Math.round(knapp.info.height * k)).webp({ quality: 86, alphaQuality: 95 }).toFile(`${AUS}/${t.k}-s.webp`);
  const fotos = [];
  const r = await sharp(t.datei).webp({ quality: 84, effort: 6 }).toFile(`${AUS}/${t.k}-roh.webp`);
  fotos.push({ bild: `/img/k/${t.k}-roh.webp`, b: r.width, h: r.height, text: t.rohText });
  for (const [i, [cx, cy, gr, text]] of t.d.entries()) {
    const left = Math.max(0, Math.min(meta.width - gr, Math.round(cx - gr / 2)));
    const top = Math.max(0, Math.min(meta.height - gr, Math.round(cy - gr / 2)));
    const d = await sharp(t.datei).extract({ left, top, width: gr, height: gr }).resize({ width: 640, height: 640, kernel: 'lanczos3' }).sharpen({ sigma: 0.8, m1: 0.5, m2: 1.2 }).webp({ quality: 84, effort: 6 }).toFile(`${AUS}/${t.k}-d${i + 1}.webp`);
    fotos.push({ bild: `/img/k/${t.k}-d${i + 1}.webp`, b: d.width, h: d.height, text });
  }
  aus[t.k] = { bild: `/img/k/${t.k}.webp`, bildKlein: `/img/k/${t.k}-s.webp`, b: gross.width, h: gross.height, fotos };
}
console.log(JSON.stringify(aus));
// Bogen zur Ansicht
const kacheln = [];
let x = 0;
for (const t of teile) for (const f of [`${t.k}.webp`, `${t.k}-roh.webp`, `${t.k}-d1.webp`, `${t.k}-d2.webp`]) {
  const buf = await sharp(`${AUS}/${f}`).flatten({ background: '#f3f3f1' }).resize({ height: 420 }).png().toBuffer();
  const mm = await sharp(buf).metadata();
  kacheln.push({ input: buf, left: x, top: 0 });
  x += mm.width + 8;
}
await sharp({ create: { width: x, height: 420, channels: 3, background: '#888888' } }).composite(kacheln).jpeg({ quality: 86 }).toFile('raw/sheets/taschen.jpg');
