// Bildmappe für die Kritiker der drei neu gebauten Funktionen (Tasche, Passform, Danke): loop/s<runde>/neu/.
// X = unser Laden, Y und Z = die Vorbilder (dieselben Aufnahmen wie für die Kaufstrecke).
// Vorher laufen lassen: node tools/ablauf.mjs && node tools/taschenblick.mjs <teil> && node tools/passformblick.mjs <teil>
// Aufruf: node tools/s-neu.mjs <runde> [quelle-der-vorbilder, z. B. loop/s7/kauf]
import sharp from 'sharp';
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
const runde = process.argv[2] || '10';
const vorbilder = process.argv[3] || 'loop/s7/kauf';
const Z = `loop/s${runde}/neu`;
mkdirSync(Z, { recursive: true });
const A = 'loop/aufnahmen/ablauf';
const R = 'raw/sheets';
let fehlt = 0;
const kopie = (von, nach) => {
  if (!existsSync(von)) {
    fehlt++;
    return void console.log('FEHLT', von);
  }
  copyFileSync(von, `${Z}/${nach}`);
};
// Lange Handy-Aufnahme in Stücke schneiden und nebeneinander setzen
async function streifen(datei, ziel, stueckH = 1600) {
  if (!existsSync(datei)) {
    fehlt++;
    return void console.log('FEHLT', datei);
  }
  const m = await sharp(datei).metadata();
  const n = Math.ceil(m.height / stueckH);
  const teile = [];
  for (let i = 0; i < n; i++) {
    const h = Math.min(stueckH, m.height - i * stueckH);
    teile.push({ input: await sharp(datei).extract({ left: 0, top: i * stueckH, width: m.width, height: h }).toBuffer(), left: i * (m.width + 16), top: 0 });
  }
  await sharp({ create: { width: n * (m.width + 16) - 16, height: Math.min(stueckH, m.height), channels: 3, background: '#2a2a2e' } }).composite(teile).jpeg({ quality: 88 }).toFile(`${Z}/${ziel}`);
}
// Tasche
kopie(`${R}/tasche-d-leer.png`, 'X-01-tasche-leer.png');
kopie(`${R}/tasche-d-voll.png`, 'X-02-tasche-ein-teil-bronze.png');
kopie(`${A}/d-10b-tasche-silber.png`, 'X-03-tasche-als-silber.png');
kopie(`${R}/tasche-m-voll.png`, 'X-04-handy-tasche-ein-teil.png');
kopie(`${R}/tasche-m-leer.png`, 'X-05-handy-tasche-leer.png');
// Passform
kopie(`${R}/pf-d-formular.png`, 'X-06-teil-gemessen-formular-offen.png');
kopie(`${R}/pf-d-tabelle.png`, 'X-07-teil-vergleich-mit-deinem-mass.png');
kopie(`${R}/pf-d-foto.png`, 'X-08-teil-deine-linien-im-foto.png');
kopie(`${R}/pf-d-raster.png`, 'X-09-raster-mit-urteilen.png');
kopie(`${R}/pf-d-raster-formular.png`, 'X-10-raster-mein-mass-formular.png');
kopie(`${R}/pf-m-formular.png`, 'X-11-handy-formular.png');
kopie(`${R}/pf-m-tabelle.png`, 'X-12-handy-vergleich.png');
kopie(`${R}/pf-m-foto.png`, 'X-13-handy-deine-linien-im-foto.png');
// Danke
kopie(`${A}/d-08-danke.png`, 'X-14-danke-kauf-1.png');
kopie(`${A}/d-10e-danke-silber.png`, 'X-15-danke-kauf-3-silber.png');
await streifen(`${A}/m-08-danke.png`, 'X-16-handy-danke.jpg');
// Vorbilder
for (const n of ['01-teil-erste-hoehe', '02-teil-weiter', '04-warenkorb', '05-kasse']) for (const v of ['Y', 'Z']) kopie(`${vorbilder}/${v}-${n}.png`, `${v}-${n}.png`);
for (const v of ['Y', 'Z']) kopie(`${vorbilder}/${v}-06-handy-teil.jpg`, `${v}-06-handy-teil.jpg`);
console.log(fehlt ? `${fehlt} Bilder fehlen` : `Mappe fertig: ${Z}`);
