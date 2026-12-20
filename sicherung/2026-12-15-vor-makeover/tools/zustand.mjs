// Zustände, die im Normaldurchlauf nicht vorkommen: Menü, Mein Maß, leerer Filter, Gold, Tablet, sehr breit.
// Aufruf: node tools/zustand.mjs
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';

const AUS = 'loop/aufnahmen/zustand2';
mkdirSync(AUS, { recursive: true });
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars'] });

async function oeffne(b, h, dpr, handy, kaeufe = 0) {
  const s = await browser.newPage();
  const fehler = [];
  s.on('console', (m) => m.type() === 'error' && fehler.push(m.text()));
  s.on('pageerror', (e) => fehler.push(String(e)));
  await s.setViewport({ width: b, height: h, deviceScaleFactor: dpr, isMobile: handy, hasTouch: handy });
  await s.goto('http://localhost:4932/', { waitUntil: 'networkidle0' });
  await s.evaluate((k) => {
    localStorage.clear();
    if (k) localStorage.setItem('tvm-kaeufe', String(k));
  }, kaeufe);
  await s.reload({ waitUntil: 'networkidle0' });
  await s.evaluate(() => document.fonts.ready);
  await warte(2200);
  s.fehler = fehler;
  return s;
}
const zu = async (s, auswahl, versatz = 0) => {
  for (let i = 0; i < 3; i++) {
    await s.evaluate((a, v) => scrollTo(0, document.querySelector(a).getBoundingClientRect().top + scrollY + v), auswahl, versatz);
    await warte(450);
  }
  await warte(800);
};
const handy = [];
const gross = [];
const knips = async (s, liste, name) => {
  await s.screenshot({ path: `${AUS}/${name}.png` });
  liste.push(`${AUS}/${name}.png`);
};

// Handy
let s = await oeffne(390, 760, 2, true);
await s.click('#menue-auf');
await warte(700);
await knips(s, handy, 'h1-menue');
await s.click('#menue-auf');
await warte(500);
await zu(s, '#drop', -56);
await s.click('#mm-auf');
await warte(700);
await knips(s, handy, 'h2-meinmass-offen');
await s.type('#mm-brust', '56');
await s.click('#meinmass button[type=submit]');
await warte(900);
await zu(s, '#raster', -70);
await knips(s, handy, 'h3-meinmass-gesetzt');
await zu(s, '#drop', -56);
await s.evaluate(() => {
  document.querySelector('#kat-wahl [data-k="Westen"]').click();
  document.querySelector('#groessen [data-g="XL"]').click();
});
await warte(1200);
await knips(s, handy, 'h4-filter-leer');
console.log('Handy Fehler:', s.fehler.length ? s.fehler : 'keine');
await s.close();

s = await oeffne(390, 760, 2, true, 5);
await zu(s, '#raster', -70);
await knips(s, handy, 'h5-gold-raster');
await s.evaluate(() => document.querySelector('[data-halte="pirelli"]').click());
await warte(700);
await knips(s, handy, 'h6-gold-reserviert');
await zu(s, '#alarm', -56);
await knips(s, handy, 'h7-gold-alarm');
console.log('Handy Gold Fehler:', s.fehler.length ? s.fehler : 'keine');
await s.close();

// Tablet, sehr breit, Desktop im Gold-Zustand
s = await oeffne(834, 1112, 1, true);
await knips(s, gross, 't1-titel');
await zu(s, '#raster', -70);
await knips(s, gross, 't2-raster');
const ueberT = await s.evaluate(() => document.documentElement.scrollWidth - innerWidth);
console.log('Tablet Überstand:', ueberT, 'Fehler:', s.fehler.length ? s.fehler : 'keine');
await s.close();
s = await oeffne(1920, 1080, 1, false);
await knips(s, gross, 'b1-titel');
await zu(s, '#drop', -70);
await knips(s, gross, 'b2-drop');
await s.close();
s = await oeffne(1440, 900, 1, false, 5);
await zu(s, '#raster', -70);
await s.hover('.stueck:nth-child(1) .kachel');
await warte(600);
await knips(s, gross, 'd1-gold-raster');
await s.close();
await browser.close();

async function bogen(dateien, kachel, ziel, maxHoch) {
  const teile = [];
  let x = 0;
  let hoch = 0;
  for (const d of dateien) {
    let buf = await sharp(d).resize({ width: kachel }).toBuffer();
    let m = await sharp(buf).metadata();
    if (m.height > maxHoch) {
      buf = await sharp(buf).extract({ left: 0, top: 0, width: kachel, height: maxHoch }).toBuffer();
      m = { height: maxHoch };
    }
    teile.push({ input: buf, left: x, top: 0 });
    x += kachel + 8;
    hoch = Math.max(hoch, m.height);
  }
  await sharp({ create: { width: x, height: hoch, channels: 3, background: '#777777' } }).composite(teile).jpeg({ quality: 85 }).toFile(ziel);
}
await bogen(handy, 340, 'raw/sheets/zustand-handy.jpg', 700);
await bogen(gross, 620, 'raw/sheets/zustand-gross.jpg', 830);
