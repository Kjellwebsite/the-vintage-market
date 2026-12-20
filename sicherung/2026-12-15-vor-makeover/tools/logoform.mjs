// Holt die Umrisse von T, V und M und schreibt sie als Pfade nach src/logo-form*.ts. Daraus baut src/logo3d.ts das 3D-Logo.
// Aufruf: node tools/logoform.mjs        → Anybody (Breite 150 %, Stärke 900), src/logo-form.ts (altes Chrom-Schild)
//         node tools/logoform.mjs wort   → Archivo 900, 12° schräg, eng (die Wortmarke seit 13.12.), src/logo-form-wort.ts
import subsetFont from 'subset-font';
import opentype from 'opentype.js';
import { readFileSync, writeFileSync } from 'node:fs';

const WORT = process.argv[2] === 'wort';
const quelle = readFileSync(WORT ? 'public/fonts/archivo.woff2' : 'public/fonts/anybody-latin.woff2');
const ttf = await subsetFont(quelle, 'TVM', { targetFormat: 'truetype', variationAxes: WORT ? { wght: 900 } : { wght: 900, wdth: 150 } });
const font = opentype.parse(ttf.buffer.slice(ttf.byteOffset, ttf.byteOffset + ttf.byteLength));
// Einheiten je 1000: die drei Buchstaben rücken zu einem Zeichen zusammen (die Wortmarke hat −0,05 em)
const SPERRUNG = WORT ? -50 : -18;
// Schräge wie die Wortmarke im Kopf (font-style: italic, von Chrome um rund 12° geneigt)
const SCHRAEG = WORT ? Math.tan((12 * Math.PI) / 180) : 0;
const gr = 1000;
let x = 0;
const konturen = [];
let vorher = null;
for (const z of 'TVM') {
  const g = font.charToGlyph(z);
  if (vorher) x += (font.getKerningValue(vorher, g) / font.unitsPerEm) * gr;
  // Befehle selbst lesen (toPathData liefert bei wiederholten Glyphen NaN)
  let kontur = [];
  for (const b of g.getPath(x, 0, gr).commands) {
    const r = (n) => Math.round(n * 10) / 10;
    const sx = (x, y) => r(x - y * SCHRAEG); // y ist hier noch nach unten gezählt
    if (b.type === 'M') {
      if (kontur.length) konturen.push(kontur);
      kontur = [['M', sx(b.x, b.y), r(-b.y)]];
    }
    else if (b.type === 'L') kontur.push(['L', sx(b.x, b.y), r(-b.y)]);
    else if (b.type === 'Q') {
      // Bögen als kurze Strecken: Das 3D-Logo liest nur Eckpunkte (die Wortmarke hat kleine Rundungen in V und M)
      const [x0, y0] = [kontur[kontur.length - 1][kontur[kontur.length - 1].length - 2], kontur[kontur.length - 1][kontur[kontur.length - 1].length - 1]];
      const [qx, qy, ex, ey] = [sx(b.x1, b.y1), r(-b.y1), sx(b.x, b.y), r(-b.y)];
      const STUECKE = 3;
      for (let i = 1; i <= STUECKE; i++) {
        const t = i / STUECKE;
        const u = 1 - t;
        kontur.push(['L', r(u * u * x0 + 2 * u * t * qx + t * t * ex), r(u * u * y0 + 2 * u * t * qy + t * t * ey)]);
      }
    }
    else if (b.type === 'C') kontur.push(['C', sx(b.x1, b.y1), r(-b.y1), sx(b.x2, b.y2), r(-b.y2), sx(b.x, b.y), r(-b.y)]);
  }
  // Diese Fassung von opentype.js schließt eine Kontur ohne Z: Sie endet mit einer Linie zurück zum Anfang
  if (kontur.length) {
    const [erster, letzter] = [kontur[0], kontur[kontur.length - 1]];
    if (letzter[0] === 'L' && letzter[1] === erster[1] && letzter[2] === erster[2]) kontur.pop();
    // Fast doppelte Punkte (unter 4 Einheiten Abstand) zu einem zusammenziehen: sonst knickt die Fase an der V-Spitze
    const rein = [];
    for (const b of kontur) {
      const v = rein[rein.length - 1];
      if (v && Math.hypot(b[1] - v[1], b[2] - v[2]) < 4) {
        v[1] = Math.round((v[1] + b[1]) * 5) / 10;
        v[2] = Math.round((v[2] + b[2]) * 5) / 10;
      } else rein.push([...b]);
    }
    // Umlaufsinn gegen den Uhrzeiger (y nach oben), wie es Kissen und Lack erwarten. Archivo liefert ihn andersherum.
    let flaeche = 0;
    rein.forEach((p, i) => {
      const q = rein[(i + 1) % rein.length];
      flaeche += p[1] * q[2] - q[1] * p[2];
    });
    if (flaeche < 0) rein.reverse();
    rein.forEach((b) => (b[0] = 'L'));
    rein[0][0] = 'M';
    konturen.push(rein);
  }
  x += (g.advanceWidth / font.unitsPerEm) * gr + SPERRUNG;
  vorher = g;
}
const punkte = konturen.flat().flatMap((b) => { const p = []; for (let i = 1; i < b.length; i += 2) p.push([b[i], b[i + 1]]); return p; });
const xs = punkte.map((p) => p[0]);
const ys = punkte.map((p) => p[1]);
const rahmen = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
writeFileSync(
  WORT ? 'src/logo-form-wort.ts' : 'src/logo-form.ts',
  `// Erzeugt von tools/logoform.mjs aus ${WORT ? 'Archivo (wght 900, 12° schräg, Sperrung −50)' : 'Anybody (wdth 150, wght 900)'}. Nicht von Hand ändern.\n// Jede Kontur ist ein Buchstabe ohne Loch; y zeigt nach oben, Einheit: 1000 = Geviert.\nexport type Befehl = ['M' | 'L', number, number] | ['Q', number, number, number, number] | ['C', number, number, number, number, number, number];\nexport const RAHMEN = ${JSON.stringify(rahmen)};\nexport const KONTUREN: Befehl[][] = ${JSON.stringify(konturen)};\n`,
);
console.log(konturen.length, 'Konturen,', punkte.length, 'Punkte, Rahmen', JSON.stringify(rahmen), 'Befehle je Kontur', konturen.map((k) => k.map((b) => b[0]).join('')).join(' | '));
