// Übersichtsbögen des ganzen Ladens zum Ansehen: Startseite, Kaufstrecke, Handy, Dashboard, Logo.
// Vorher laufen lassen: node tools/ablauf.mjs && node tools/ownerlauf.mjs && node tools/schluss.mjs (der Dev-Server muss laufen).
// Aufruf: node tools/ueberblick.mjs   → loop/ueberblick/*.jpg
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
import { mkdirSync, existsSync } from 'node:fs';
const B = 'http://localhost:4932';
const AUS = 'loop/ueberblick';
mkdirSync(`${AUS}/roh`, { recursive: true });
const warte = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- Startseite: Abschnitt für Abschnitt ---------- */
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars'] });
async function startseite(art, breite, hoehe, handy) {
  const s = await browser.newPage();
  await s.setViewport({ width: breite, height: hoehe, deviceScaleFactor: handy ? 2 : 1, isMobile: handy, hasTouch: handy });
  await s.goto(`${B}/`, { waitUntil: 'networkidle0' });
  await warte(1500);
  const bild = async (name) => s.screenshot({ path: `${AUS}/roh/${art}-${name}.png` });
  await bild('1-titel');
  for (const [name, wahl, versatz] of [
    ['2-kategorien', '#kategorien', 0],
    ['3-drop', '#drop', 0],
    ['4-geprueft', '#geprueft', 0],
    ['5-rang', '#rang', 0.9],
    ['6-alarm', '#alarm', 0],
    ['7-fragen', '#fragen', 0],
  ]) {
    await s.evaluate(
      (w, v) => {
        const e = document.querySelector(w);
        const oben = e.getBoundingClientRect().top + scrollY;
        scrollTo(0, oben - 70 + v * innerHeight);
      },
      wahl,
      versatz,
    );
    await warte(1400);
    await bild(name);
  }
  await s.close();
}
await startseite('d', 1440, 900, false);
await startseite('m', 390, 844, true);
await browser.close();

/* ---------- Bögen ---------- */
const HG = '#e9e9e6';
const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
async function bogen(datei, titel, kacheln, hoch, spalten) {
  const RAND = 28;
  const LUFT = 22;
  const SCHRIFT = 30;
  const fertig = [];
  for (const [pfad, text, oben] of kacheln) {
    if (!existsSync(pfad)) {
      console.log('FEHLT', pfad);
      continue;
    }
    const m = await sharp(pfad).metadata();
    // lange Aufnahmen (ganze Seiten) oben anschneiden: auf "oben" Bildpunkte, sonst auf knapp das Doppelte der Breite
    const hMax = oben ? Math.min(oben, m.height) : Math.round(m.width * 1.9);
    const roh = m.height > hMax ? sharp(pfad).extract({ left: 0, top: 0, width: m.width, height: hMax }) : sharp(pfad);
    const buf = await roh.resize({ height: hoch }).png().toBuffer();
    fertig.push({ buf, b: (await sharp(buf).metadata()).width, text });
  }
  const reihen = [];
  for (let i = 0; i < fertig.length; i += spalten) reihen.push(fertig.slice(i, i + spalten));
  const breite = Math.max(...reihen.map((r) => r.reduce((s, k) => s + k.b, 0) + LUFT * (r.length - 1))) + 2 * RAND;
  const hoehe = 70 + reihen.length * (hoch + SCHRIFT + LUFT) + RAND;
  const teile = [{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${breite}" height="60"><text x="${RAND}" y="42" font-family="Helvetica, Arial, sans-serif" font-size="28" font-weight="700" fill="#0a0a0c">${esc(titel)}</text></svg>`), left: 0, top: 6 }];
  let y = 70;
  for (const r of reihen) {
    let x = RAND;
    for (const k of r) {
      teile.push({ input: k.buf, left: x, top: y });
      teile.push({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${k.b}" height="${SCHRIFT}"><text x="0" y="21" font-family="Helvetica, Arial, sans-serif" font-size="17" fill="#3a3a40">${esc(k.text)}</text></svg>`), left: x, top: y + hoch + 3 });
      x += k.b + LUFT;
    }
    y += hoch + SCHRIFT + LUFT;
  }
  await sharp({ create: { width: breite, height: hoehe, channels: 3, background: HG } }).composite(teile).jpeg({ quality: 88 }).toFile(`${AUS}/${datei}`);
  console.log(`${AUS}/${datei}`, breite, hoehe);
}
const R = `${AUS}/roh`;
const A = 'loop/aufnahmen/ablauf';
const O = 'loop/aufnahmen/owner';
const S = 'loop/aufnahmen/schluss';
await bogen('1-startseite.jpg', 'Startseite (Desktop)', [
  [`${R}/d-1-titel.png`, 'Titel mit Film'],
  [`${R}/d-2-kategorien.png`, 'Kategorien'],
  [`${R}/d-3-drop.png`, 'Drop: Filter und Raster'],
  [`${R}/d-4-geprueft.png`, 'Geprüft'],
  [`${R}/d-5-rang.png`, 'Rang: Bronze, Silber, Gold'],
  [`${R}/d-6-alarm.png`, 'Drop-Alarm'],
  [`${R}/d-7-fragen.png`, 'Fragen'],
  [`${S}/d-fuss.png`, 'Fuß mit dem 3D-Logo'],
], 430, 4);
await bogen('2-kaufstrecke.jpg', 'Kaufstrecke (Desktop)', [
  [`${A}/d-03-teil.png`, 'Teil-Seite'],
  [`${A}/d-03c-teil-masse.png`, 'Maße in cm am Bild'],
  [`${A}/d-04-tasche.png`, 'Tasche'],
  [`${A}/d-05-kasse-vor-anmeldung.png`, 'Kasse'],
  [`${A}/d-07-zahlung.png`, 'Zahlung (Testzahlung)'],
  [`${A}/d-08-danke.png`, 'Danke', 900],
  [`${A}/d-09-konto-unterwegs.png`, 'Konto: Bestellung unterwegs', 900],
  [`${A}/d-10-teil-silber.png`, 'Silber: 10 % auf alles', 900],
  [`${A}/d-12-vorzugang-gold.png`, 'Gold: 24 Stunden früher im Drop', 900],
  [`${A}/d-13b-teil-reserviert.png`, 'Gold: Teil reserviert', 900],
  [`${A}/d-14-konto-gold.png`, 'Gold: Konto mit Reservierungen', 900],
], 430, 3);
await bogen('3-handy.jpg', 'Am Handy', [
  [`${R}/m-1-titel.png`, 'Titel'],
  [`${R}/m-3-drop.png`, 'Drop'],
  [`${R}/m-5-rang.png`, 'Rang'],
  [`${A}/m-03-teil.png`, 'Teil-Seite'],
  [`${A}/m-04-tasche.png`, 'Tasche'],
  [`${A}/m-05-kasse.png`, 'Kasse'],
  [`${A}/m-06-konto.png`, 'Konto'],
  [`${S}/m-fuss.png`, 'Fuß mit Logo'],
], 760, 8);
await bogen('4-dashboard.jpg', 'Owner-Dashboard (ruht seit Runde 2)', [
  [`${O}/d-01-uebersicht.png`, 'Übersicht'],
  [`${O}/d-02-bestellung-zu-versenden.png`, 'Bestellung: zu versenden'],
  [`${O}/d-05-drops.png`, 'Drops'],
  [`${O}/d-06-teile.png`, 'Teile'],
  [`${O}/d-07-teil-bearbeiten.png`, 'Teil bearbeiten'],
  [`${O}/d-09-kunden.png`, 'Kunden'],
], 430, 3);
