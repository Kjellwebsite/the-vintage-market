// Setzt Bilder in Reihen nebeneinander (gleiche Höhe), optional mit Nummern. Für Kontaktbögen der Schleife.
// Aufruf: node tools/reihe.mjs <ziel.jpg> <hoehe> <spalten|0> <bild> [bild …]   (Spalten 0 = alles in einer Reihe)
// Vor einem Bild darf "=Text" stehen: das wird als Etikett auf das nächste Bild gesetzt.
import sharp from 'sharp';
const [ziel, hStr, spStr, ...rest] = process.argv.slice(2);
const H = Number(hStr);
const spalten = Number(spStr);
const eintraege = [];
let etikett = null;
for (const r of rest) {
  if (r.startsWith('=')) etikett = r.slice(1);
  else {
    eintraege.push({ datei: r, etikett });
    etikett = null;
  }
}
const kacheln = [];
for (const e of eintraege) {
  let buf = await sharp(e.datei).resize({ height: H }).toBuffer();
  const m = await sharp(buf).metadata();
  if (e.etikett) {
    const b = Math.min(m.width, 14 + e.etikett.length * 10);
    const svg = Buffer.from(`<svg width="${m.width}" height="${H}"><rect width="${b}" height="26" fill="#000"/><text x="7" y="19" font-family="Helvetica" font-size="16" font-weight="700" fill="#fff">${e.etikett.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text></svg>`);
    buf = await sharp(buf).composite([{ input: svg }]).toBuffer();
  }
  kacheln.push({ buf, w: m.width });
}
const reihen = [];
if (spalten > 0) for (let i = 0; i < kacheln.length; i += spalten) reihen.push(kacheln.slice(i, i + spalten));
else reihen.push(kacheln);
const FUGE = 10;
const breite = Math.max(...reihen.map((r) => r.reduce((s, k) => s + k.w + FUGE, FUGE)));
const teile = [];
reihen.forEach((r, j) => {
  let x = FUGE;
  for (const k of r) {
    teile.push({ input: k.buf, left: x, top: FUGE + j * (H + FUGE) });
    x += k.w + FUGE;
  }
});
await sharp({ create: { width: breite, height: FUGE + reihen.length * (H + FUGE), channels: 3, background: '#2a2a2e' } })
  .composite(teile)
  .jpeg({ quality: 86 })
  .toFile(ziel);
console.log(ziel, breite, 'x', FUGE + reihen.length * (H + FUGE));
