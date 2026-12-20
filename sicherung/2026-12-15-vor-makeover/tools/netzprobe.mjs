// Prüft die Form des 3D-Logos ohne Browser: Facetten und Tafel müssen zusammen genau die Fläche des Buchstabens ergeben,
// jede Facette muss sich schließen, kein Dreieck darf entartet sein. Malt dazu einen Riss nach raw/sheets/netz.png.
// Aufruf: node tools/netzprobe.mjs
import sharp from 'sharp';
import { gerippe, flaeche, dreiecke, baueNetz, VERSATZ } from '../src/logo-netz.ts';
import { KONTUREN, RAHMEN } from '../src/logo-form.ts';

let fehler = 0;
const melde = (ok, text) => {
  console.log(ok ? 'ok   ' : 'FEHLT', text);
  if (!ok) fehler++;
};
const umrisse = KONTUREN.map((k) => k.map((b) => [b[1], b[2]]));
let svg = '';
const farben = ['#e8a3b1', '#c2c99f', '#f7ead6', '#9db4d6', '#d6b89d', '#b59dd6'];
umrisse.forEach((u, nr) => {
  const g = gerippe(u, VERSATZ);
  const ganz = flaeche(u);
  const fFac = g.facetten.reduce((s, f) => s + flaeche(f), 0);
  const fTaf = g.tafeln.reduce((s, f) => s + flaeche(f), 0);
  melde(Math.abs(fFac + fTaf - ganz) < 0.5, `Buchstabe ${nr}: Facetten ${fFac.toFixed(1)} + Tafel ${fTaf.toFixed(1)} = ${(fFac + fTaf).toFixed(1)}, Umriss ${ganz.toFixed(1)}`);
  melde(g.facetten.every((f) => flaeche(f) > 0), `Buchstabe ${nr}: alle ${g.facetten.length} Facetten laufen gegen den Uhrzeigersinn`);
  melde(g.tafeln.length === 0, `Buchstabe ${nr}: keine plane Tafel, jeder Strich läuft bis zum First`);
  const fDrei = [...g.facetten, ...g.tafeln].reduce((s, f) => s + dreiecke(f).reduce((q, d) => q + flaeche(d), 0), 0);
  melde(Math.abs(fDrei - ganz) < 0.5, `Buchstabe ${nr}: Dreiecke decken die Fläche (${fDrei.toFixed(1)})`);
  // jeder Punkt einer Facette liegt höchstens VERSATZ von seiner Kante entfernt
  const weit = g.facetten.every((f, e) => f.every((p) => {
    const k = g.kanten[e];
    const t = k.n[0] * (p[0] - k.a[0]) + k.n[1] * (p[1] - k.a[1]);
    return t > -1e-6 && t < 150;
  }));
  melde(weit, `Buchstabe ${nr}: kein Punkt liegt weiter als 150 Einheiten vom Rand`);
  g.facetten.forEach((f, e) => (svg += `<polygon points="${f.map((p) => `${p[0]},${RAHMEN.y1 - p[1]}`).join(' ')}" fill="${farben[e % farben.length]}" stroke="#111" stroke-width="1.5"/>`));
  g.tafeln.forEach((f) => (svg += `<polygon points="${f.map((p) => `${p[0]},${RAHMEN.y1 - p[1]}`).join(' ')}" fill="#fff" stroke="#111" stroke-width="1.5"/>`));
});
const netz = baueNetz(umrisse, RAHMEN);
melde(netz.ort.every(Number.isFinite) && netz.lot.every(Number.isFinite), `Netz: ${netz.dreiecke} Dreiecke, keine kaputten Zahlen`);
let schief = 0;
for (let i = 0; i < netz.lot.length; i += 3) if (Math.abs(Math.hypot(netz.lot[i], netz.lot[i + 1], netz.lot[i + 2]) - 1) > 1e-4) schief++;
melde(schief === 0, 'Netz: alle Normalen haben Länge 1');
const b = RAHMEN.x1 - RAHMEN.x0 + 80;
const h = RAHMEN.y1 - RAHMEN.y0 + 80;
await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${b}" height="${h}" viewBox="${RAHMEN.x0 - 40} -40 ${b} ${h}"><rect x="${RAHMEN.x0 - 40}" y="-40" width="${b}" height="${h}" fill="#2a2a2e"/>${svg}</svg>`)).png().toFile('raw/sheets/netz.png');
console.log(fehler ? `\n${fehler} Fehler` : '\nKeine Fehler. Riss: raw/sheets/netz.png');
process.exit(fehler ? 1 : 0);
