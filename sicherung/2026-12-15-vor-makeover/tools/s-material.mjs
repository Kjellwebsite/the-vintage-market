// Stellt die Bildmappen für die Kritiker der Schleife zusammen: loop/s<runde>/{kauf,dash,logo}/ mit X = eine Seite, Y und Z = andere.
// Vorher laufen lassen: node tools/ablauf.mjs && node tools/ownerlauf.mjs && node tools/schluss.mjs
// Aufruf: node tools/s-material.mjs <runde> [kauf|dash|logo]
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
import { mkdirSync, copyFileSync, existsSync } from 'node:fs';
const runde = process.argv[2] || '1';
const nur = process.argv[3] || 'alles';
const Z = `loop/s${runde}`;
for (const o of ['kauf', 'dash', 'logo']) mkdirSync(`${Z}/${o}`, { recursive: true });
const A = 'loop/aufnahmen/ablauf';
const O = 'loop/aufnahmen/owner';
const S = 'loop/aufnahmen/schluss';
const N = 'bar/neu';

// Lange Handy-Aufnahme in Stücke schneiden und nebeneinander setzen
async function streifen(datei, ziel, stueckH = 1600) {
  const m = await sharp(datei).metadata();
  const n = Math.ceil(m.height / stueckH);
  const teile = [];
  for (let i = 0; i < n; i++) {
    const h = Math.min(stueckH, m.height - i * stueckH);
    teile.push({ input: await sharp(datei).extract({ left: 0, top: i * stueckH, width: m.width, height: h }).toBuffer(), left: i * (m.width + 16), top: 0 });
  }
  await sharp({ create: { width: n * (m.width + 16) - 16, height: Math.min(stueckH, m.height), channels: 3, background: '#2a2a2e' } }).composite(teile).jpeg({ quality: 88 }).toFile(ziel);
}
async function reihe(dateien, ziel, H) {
  const teile = [];
  let x = 0;
  for (const f of dateien) {
    const buf = await sharp(f).resize({ height: H }).toBuffer();
    const m = await sharp(buf).metadata();
    teile.push({ input: buf, left: x, top: 0 });
    x += m.width + 16;
  }
  await sharp({ create: { width: x - 16, height: H, channels: 3, background: '#2a2a2e' } }).composite(teile).jpeg({ quality: 88 }).toFile(ziel);
}
const kopie = (von, nach) => {
  if (!existsSync(von)) return void console.log('FEHLT', von);
  copyFileSync(von, nach);
};

/* ---------- Kauf ---------- */
if (nur === 'alles' || nur === 'kauf') {
  const eigen = [
    ['d-03-teil', '01-teil-erste-hoehe'],
    ['d-03b-teil-ganz', '02-teil-ganze-seite'],
    ['d-03c-teil-masse', '03-teil-cm-am-bild'],
    ['d-04-tasche', '04-tasche'],
    ['d-05-kasse-vor-anmeldung', '05-kasse-vor-anmeldung'],
    ['d-06-kasse-mit-fehler', '06-kasse-angemeldet-mit-fehler'],
    ['d-07-zahlung', '07-zahlung'],
    ['d-08-danke', '08-danke'],
    ['d-09-konto-unterwegs', '09-konto-bestellung-unterwegs'],
    ['d-09c-konto-rueckgabe', '10-konto-rueckgabe-angemeldet'],
    ['d-10-teil-silber', '11-teil-als-silber'],
    ['d-10b-tasche-silber', '12-tasche-als-silber'],
    ['d-10c-kasse-silber', '13-kasse-als-silber'],
    ['d-10e-danke-silber', '14-danke-als-silber-zweiter-kauf'],
    ['d-11-vorzugang-bronze', '15-drop-als-bronze-am-vorabend-gold-kauft-schon'],
    ['d-12-vorzugang-gold', '16-drop-als-gold-vorzugang'],
    ['d-13-teil-gold', '17-teil-aus-drop-15-als-gold'],
    ['d-13b-teil-reserviert', '18-teil-als-gold-reserviert'],
    ['d-13c-teil-umlegen', '19-anderes-teil-als-gold-reservierung-umlegen'],
    ['d-13d-teil-reserviert-fuer-andere', '20-reserviertes-teil-als-bronze'],
    ['d-14-konto-gold', '21-konto-als-gold-zwei-reservierungen'],
    ['m-03b-teil-zweites-foto', '23-handy-teil-zweites-foto'],
    ['m-04-tasche', '24-handy-tasche'],
  ];
  for (const [von, nach] of eigen) kopie(`${A}/${von}.png`, `${Z}/kauf/X-${nach}.png`);
  await streifen(`${A}/m-03-teil.png`, `${Z}/kauf/X-22-handy-teil.jpg`);
  await streifen(`${A}/m-05-kasse.png`, `${Z}/kauf/X-25-handy-kasse.jpg`);
  await streifen(`${A}/m-06-konto.png`, `${Z}/kauf/X-26-handy-konto-anmeldung.jpg`);
  for (const [kurz, buchstabe] of [
    ['a', 'Y'],
    ['b', 'Z'],
  ]) {
    kopie(`${N}/${kurz}-teil-d-1.png`, `${Z}/kauf/${buchstabe}-01-teil-erste-hoehe.png`);
    kopie(`${N}/${kurz}-teil-d-2.png`, `${Z}/kauf/${buchstabe}-02-teil-weiter.png`);
    kopie(`${N}/${kurz}-teil-d-3.png`, `${Z}/kauf/${buchstabe}-03-teil-unten.png`);
    kopie(`${N}/${kurz}-korb-d-1.png`, `${Z}/kauf/${buchstabe}-04-warenkorb.png`);
    kopie(`${N}/${kurz}-kasse-d-1.png`, `${Z}/kauf/${buchstabe}-05-kasse.png`);
    await reihe([1, 2, 3, 4].map((i) => `${N}/${kurz}-teil-m-${i}.png`), `${Z}/kauf/${buchstabe}-06-handy-teil.jpg`, 1600);
  }
}

/* ---------- Dashboard ---------- */
if (nur === 'alles' || nur === 'dash') {
  const eigen = [
    ['d-00-anmeldung', '01-anmeldung'],
    ['d-01-uebersicht', '02-uebersicht'],
    ['d-02-bestellung-zu-versenden', '03-bestellung-zu-versenden'],
    ['d-03-bestellung-rueckgabe', '04-bestellung-rueckgabe-zweiter-klick'],
    ['d-04-bestellungen-alle', '05-bestellungen-alle'],
    ['d-05-drops', '06-drops-neuer-drop'],
    ['d-06-teile', '07-teile-drop-14'],
    ['d-07-teil-bearbeiten', '08-teil-bearbeiten'],
    ['d-08-kunde-offen', '09-kunde-offen'],
    ['d-09-kunden', '10-kunden'],
    ['d-10-alarm-und-post', '11-alarm-und-post'],
    ['d-11-einstellungen', '12-einstellungen'],
  ];
  for (const [von, nach] of eigen) kopie(`${O}/${von}.png`, `${Z}/dash/X-${nach}.png`);
  await streifen(`${O}/m-01-uebersicht.png`, `${Z}/dash/X-13-handy-uebersicht.jpg`, 1600);
  kopie(`${O}/m-02-bestellungen.png`, `${Z}/dash/X-14-handy-bestellungen.png`);
  await streifen(`${O}/m-03-teil-bearbeiten.png`, `${Z}/dash/X-15-handy-teil-bearbeiten.jpg`, 1600);
  kopie(`${N}/roh/shopify-orders-0.jpg`, `${Z}/dash/Y-01-bestellungen.jpg`);
  kopie(`${N}/roh/shopify-orders-1.jpg`, `${Z}/dash/Y-02-bestand.jpg`);
  kopie(`${N}/roh/shopify-analytics-0.png`, `${Z}/dash/Y-03-auswertung.png`);
  kopie(`${N}/dash-plausible-hell-1.png`, `${Z}/dash/Z-01-statistik.png`);
  kopie(`${N}/dash-plausible-hell-2.png`, `${Z}/dash/Z-02-statistik-weiter.png`);
}

/* ---------- Logo ---------- */
if (nur === 'alles' || nur === 'logo') {
  const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars'] });
  const s = await browser.newPage();
  await s.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
  await s.goto('http://localhost:4932/', { waitUntil: 'networkidle2' });
  await s.waitForSelector('.stueck');
  const zumFuss = () => s.evaluate(() => document.querySelector('.fuss').scrollIntoView({ block: 'end' }));
  await zumFuss();
  await s.waitForSelector('#fuss-logo.lebt', { timeout: 20000 });
  await new Promise((r) => setTimeout(r, 700));
  await s.screenshot({ path: `${Z}/logo/X-02-fuss-das-licht-wandert.png` });
  await new Promise((r) => setTimeout(r, 3600));
  await s.screenshot({ path: `${Z}/logo/X-01-fuss.png` });
  const kasten = await s.evaluate(() => {
    const r = document.querySelector('#fuss-logo').getBoundingClientRect();
    return { x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height };
  });
  // Nahaufnahme: die Mitte der Fläche, in doppelter Auflösung
  await s.screenshot({ path: `${Z}/logo/X-03-nah.png`, clip: { x: kasten.x + kasten.width * 0.4, y: kasten.y + kasten.height * 0.22, width: kasten.width * 0.44, height: kasten.height * 0.56 } });
  // mit dem Zeiger gekippt (die Nahaufnahme kann die Seite verschieben, deshalb neu ausrichten)
  await zumFuss();
  const neu = await s.evaluate(() => {
    const r = document.querySelector('#fuss-logo').getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height };
  });
  await s.mouse.move(neu.x + neu.width * 0.08, neu.y + neu.height * 0.2);
  await new Promise((r) => setTimeout(r, 1600));
  await s.screenshot({ path: `${Z}/logo/X-04-fuss-vom-zeiger-gekippt.png` });
  await browser.close();
  kopie(`${S}/m-fuss.png`, `${Z}/logo/X-05-handy-fuss.png`);
  kopie(`${S}/d-fuss-unterseite.png`, `${Z}/logo/X-06-fuss-unterseite-standbild.png`);
  kopie(`${S}/d-owner-anmeldung.png`, `${Z}/logo/X-07-owner-anmeldung.png`);
  kopie('public/logo/tvm-512.png', `${Z}/logo/X-08-app-symbol-512.png`);
  await sharp('public/logo/tvm-64.png').resize(384, 384, { kernel: 'nearest' }).toFile(`${Z}/logo/X-09-favicon-64-sechsfach.png`);
  await sharp('public/logo/tvm-teilen.jpg').toFile(`${Z}/logo/X-10-vorschaubild.png`);
  kopie(`${N}/chrom-1.jpg`, `${Z}/logo/Y-01.jpg`);
  kopie(`${N}/chrom-15.jpg`, `${Z}/logo/Y-02.jpg`);
  kopie(`${N}/chrom-30.jpg`, `${Z}/logo/Y-03.jpg`);
  kopie(`${N}/chrom-38.jpg`, `${Z}/logo/Y-04.jpg`);
}
console.log('Mappen fertig:', Z, nur);
