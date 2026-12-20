// Weitere Ansichten der sechs Teile aus Kjells Originalfotos: das unbearbeitete Foto und zwei Nahaufnahmen (echte Bildpunkte,
// nur ausgeschnitten und maßvoll hochgerechnet). Schreibt nach public/img/k/<kennung>-roh.webp, -d1.webp, -d2.webp
// und druckt die Zeilen für STARTFOTOS in server/src/db.rs. Aufruf: node tools/kfotos.mjs
import sharp from 'sharp';
const AUS = 'public/img/k';
// Ausschnitt: [Mitte x, Mitte y, Kantenlänge] in Bildpunkten des Originals
const teile = [
  { k: 'softshell', datei: 'raw/kjell/1.png', roh: { left: 0, top: 172, width: 736, height: 920 }, rohText: 'Die Jacke von vorn, ganze Ansicht', d: [[225, 395, 270, 'Goggle-Kapuze mit beiden Linsen'], [330, 690, 300, 'Reißverschluss und Brusttasche']] },
  { k: 'pirelli', datei: 'raw/kjell/2.webp', rohText: 'Unbearbeitetes Foto: die Jacke am Bügel', d: [[385, 380, 340, 'Pirelli-, Prada- und Luna-Rossa-Druck auf der Brust'], [330, 700, 320, 'Bund mit Streifen und Reißverschluss']] },
  { k: 'kapuze', datei: 'raw/kjell/3.webp', rohText: 'Unbearbeitetes Foto: die Jacke liegend', d: [[270, 380, 340, 'Pirelli- und Luna-Rossa-Druck auf der Brust'], [250, 140, 300, 'Kapuze von innen']] },
  { k: 'goggle', datei: 'raw/kjell/4.webp', rohText: 'Unbearbeitetes Foto: Weste und Jacke zusammen', d: [[225, 300, 290, 'Goggle-Kapuze der Weste'], [370, 150, 290, 'Goggle-Kapuze der Jacke mit Etikett']] },
  { k: 'keepall', datei: 'raw/kjell/5.webp', rohText: 'Unbearbeitetes Foto: die Tasche auf der Bank', d: [[280, 430, 320, 'Ledergriffe und Naht'], [430, 560, 300, 'Monogram-Canvas und Riemen']] },
  { k: 'stone-grau', datei: 'raw/kjell/6.webp', roh: { left: 0, top: 110, width: 400, height: 900 }, rohText: 'Unbearbeitetes Foto: die Jacke am Bügel', d: [[285, 425, 250, 'Kompass-Badge am Ärmel'], [170, 300, 300, 'Kragen und Reißverschluss']] },
];
const zeilen = [];
const bogen = [];
for (const t of teile) {
  const meta = await sharp(t.datei).metadata();
  const fotos = [];
  const roh = sharp(t.datei);
  if (t.roh) roh.extract(t.roh);
  const r = await roh.webp({ quality: 84, effort: 6 }).toFile(`${AUS}/${t.k}-roh.webp`);
  fotos.push({ bild: `/img/k/${t.k}-roh.webp`, b: r.width, h: r.height, text: t.rohText });
  for (const [i, [cx, cy, gr, text]] of t.d.entries()) {
    const left = Math.max(0, Math.min(meta.width - gr, Math.round(cx - gr / 2)));
    const top = Math.max(0, Math.min(meta.height - gr, Math.round(cy - gr / 2)));
    const d = await sharp(t.datei).extract({ left, top, width: gr, height: gr }).resize({ width: 640, height: 640, kernel: 'lanczos3' }).sharpen({ sigma: 0.8, m1: 0.5, m2: 1.2 }).webp({ quality: 84, effort: 6 }).toFile(`${AUS}/${t.k}-d${i + 1}.webp`);
    fotos.push({ bild: `/img/k/${t.k}-d${i + 1}.webp`, b: d.width, h: d.height, text });
  }
  zeilen.push(`    ("${t.k}", r#"${JSON.stringify(fotos)}"#),`);
  for (const f of fotos) bogen.push({ input: await sharp('public' + f.bild).resize({ height: 300 }).toBuffer(), b: Math.round((f.b / f.h) * 300) });
}
let x = 0;
const kacheln = bogen.map((q) => {
  const k = { input: q.input, left: x, top: 0 };
  x += q.b + 6;
  return k;
});
await sharp({ create: { width: x, height: 300, channels: 3, background: '#2a2a2e' } }).composite(kacheln).jpeg({ quality: 86 }).toFile('raw/sheets/kfotos.jpg');
console.log(zeilen.join('\n'));
console.log('Bogen: raw/sheets/kfotos.jpg', x, 'px breit');
