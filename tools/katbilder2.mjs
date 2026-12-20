// Kategorie-Fotos aus Kjells echten Aufnahmen (12.12.2026) statt der Unsplash-Platzhalter: 3:4, 900 und 480 breit.
// Echte Fotos, nur zugeschnitten. Aufruf: node tools/katbilder2.mjs
import sharp from 'sharp';
// [Name, Rohfoto, Ausschnitt-Mitte x/y in Anteilen, Anteil der Höhe]
const liste = [
  ['kat-jacken', 'raw/kjell/15.webp', 0.5, 0.5, 0.9],
  ['kat-pullover', 'raw/kjell/13.webp', 0.48, 0.5, 0.9],
  ['kat-taschen', 'raw/hoch/5.png', 0.5, 0.5, 1],
  ['kat-alle', 'raw/kjell/9.webp', 0.5, 0.52, 0.95],
];
for (const [name, datei, mx, my, anteil] of liste) {
  const m = await sharp(datei).metadata();
  let h = Math.round(m.height * anteil);
  let b = Math.round((h * 3) / 4);
  if (b > m.width) {
    b = m.width;
    h = Math.round((b * 4) / 3);
  }
  const left = Math.max(0, Math.min(m.width - b, Math.round(m.width * mx - b / 2)));
  const top = Math.max(0, Math.min(m.height - h, Math.round(m.height * my - h / 2)));
  const roh = sharp(datei).extract({ left, top, width: b, height: h });
  await roh.clone().resize(900, 1200).webp({ quality: 80, effort: 6 }).toFile(`public/img/${name}.webp`);
  await roh.clone().resize(480, 640).webp({ quality: 78, effort: 6 }).toFile(`public/img/${name}-s.webp`);
  console.log(name, m.width, m.height, '→', b, h);
}
