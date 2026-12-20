// Prüft die Kissen-Form des Logos ohne Browser: Die Oberseite deckt die Fläche der Buchstaben (bis auf die gerundeten Ecken),
// alle Zahlen sind endlich, alle Normalen haben Länge 1 und zeigen zur Kamera. Das Netz hat keine Risse: Jede Kante der
// Oberseite gehört zu zwei Dreiecken oder liegt auf dem Umriss, und dort schließt die Flanke mit denselben Punkten an.
// Aufruf: node tools/kissenprobe.mjs
import { baueKissen, diagnose, plakettenUmrisse } from '../src/logo-kissen.ts';
import { flaeche, WAND } from '../src/logo-netz.ts';
import { KONTUREN, RAHMEN } from '../src/logo-form.ts';
let fehler = 0;
const melde = (ok, text) => {
  console.log(ok ? 'ok   ' : 'FEHLT', text);
  if (!ok) fehler++;
};
const umrisse = plakettenUmrisse(KONTUREN.map((k) => k.map((b) => [b[1], b[2]])));
const t0 = performance.now();
const n = baueKissen(umrisse, RAHMEN, { x: 0, y: 0 });
const dauer = performance.now() - t0;
melde(n.ort.every(Number.isFinite) && n.lot.every(Number.isFinite), `Netz: ${n.dreiecke} Dreiecke in ${dauer.toFixed(0)} ms, keine kaputten Zahlen`);
let oben = 0;
let schief = 0;
let rueck = 0;
let hoechste = 0;
let flachste = 1;
let verdreht = 0;
// Kanten der Oberseite und der Flanken-Oberkante, nach ihren Endpunkten (auf ein Tausendstel genau)
const name = (i) => `${Math.round(n.ort[i] * 1000)},${Math.round(n.ort[i + 1] * 1000)},${Math.round(n.ort[i + 2] * 1000)}`;
const kanteVon = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
const obenKanten = new Map();
const flankenKanten = new Map();
for (let i = 0; i < n.ort.length; i += 9) {
  const [ax, ay, bx, by, cx, cy] = [n.ort[i], n.ort[i + 1], n.ort[i + 3], n.ort[i + 4], n.ort[i + 6], n.ort[i + 7]];
  const flanke = n.lot[i + 2] === 0 && n.lot[i + 5] === 0;
  const fl = ((bx - ax) * (cy - ay) - (by - ay) * (cx - ax)) / 2;
  if (!flanke) oben += fl;
  if (!flanke && fl < 0) verdreht++;
  const namen = [name(i), name(i + 3), name(i + 6)];
  for (let k = 0; k < 3; k++) {
    const [a, b] = [namen[k], namen[(k + 1) % 3]];
    if (!flanke) obenKanten.set(kanteVon(a, b), (obenKanten.get(kanteVon(a, b)) ?? 0) + 1);
    else if (n.ort[i + k * 3 + 2] === WAND && n.ort[i + ((k + 1) % 3) * 3 + 2] === WAND) flankenKanten.set(kanteVon(a, b), (flankenKanten.get(kanteVon(a, b)) ?? 0) + 1);
  }
  for (let k = 0; k < 9; k += 3) {
    const l = Math.hypot(n.lot[i + k], n.lot[i + k + 1], n.lot[i + k + 2]);
    if (Math.abs(l - 1) > 1e-4) schief++;
    if (!flanke && n.lot[i + k + 2] <= 0) rueck++;
    if (!flanke) {
      hoechste = Math.max(hoechste, n.ort[i + k + 2]);
      flachste = Math.min(flachste, n.lot[i + k + 2]);
    }
  }
}
const soll = umrisse.reduce((s, u) => s + flaeche(u), 0);
melde(Math.abs(oben - soll) / soll < 0.006, `Oberseite deckt die Buchstaben: ${oben.toFixed(0)} von ${soll.toFixed(0)} (${((oben / soll) * 100).toFixed(2)} %, der Rest sind die gerundeten Ecken)`);
melde(verdreht === 0, 'kein Dreieck der Oberseite liegt verkehrt herum');
{
  let offen = 0;
  let mehrfach = 0;
  let ohneFlanke = 0;
  let rand = 0;
  for (const [k, zahl] of obenKanten) {
    if (zahl > 2) mehrfach++;
    if (zahl !== 1) continue;
    rand++;
    // freie Kante: Beide Enden müssen auf dem Umriss liegen (Höhe des Ansatzes) und die Flanke muss dieselbe Kante haben
    if (!k.split('|').every((e) => Number(e.split(',')[2]) === WAND * 1000)) offen++;
    else if (!flankenKanten.has(k)) ohneFlanke++;
  }
  melde(offen === 0 && mehrfach === 0, `keine Risse: ${obenKanten.size} Kanten, ${rand} davon auf dem Umriss, ${offen} offen im Inneren, ${mehrfach} mehrfach belegt`);
  melde(ohneFlanke === 0 && flankenKanten.size === rand, `die Flanke schließt an denselben Punkten an (${flankenKanten.size} Kanten, ${ohneFlanke} ohne Gegenstück)`);
}
melde(diagnose.zellenOhneAbschluss === 0, 'jede Zelle am Rand ließ sich schließen');
melde(diagnose.rest.every((r) => r <= 1e-4) && diagnose.durchgaenge.every((d) => d < 1500), `das Feld ist ausgerechnet: ${diagnose.durchgaenge.join(', ')} Durchgänge für ${diagnose.knoten} Knoten`);
melde(schief === 0, 'alle Normalen haben Länge 1');
melde(rueck === 0, 'keine Normale der Oberseite zeigt nach hinten');
melde(hoechste > 25 && hoechste < 160, `größte Höhe über dem Grund: ${hoechste.toFixed(1)} Einheiten`);
melde(Math.acos(flachste) * (180 / Math.PI) <= 50.5, `steilste Stelle: ${(Math.acos(flachste) * (180 / Math.PI)).toFixed(1)}° (Rand 50°)`);
console.log(fehler ? `\n${fehler} Fehler` : '\nKeine Fehler.');
process.exit(fehler ? 1 : 0);
