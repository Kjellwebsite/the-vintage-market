// Aufnahmen der Luxus-Fassung an Desktop und Handy, dazu Kontaktbögen und einfache Messwerte.
// Aufruf: node tools/lux.mjs [basis-url]
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';

const BASIS = process.argv[2] || 'http://localhost:4932';
const AUS = 'loop/aufnahmen/lux';
mkdirSync(AUS, { recursive: true });
const warte = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: 'new',
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars'],
});

async function lauf(kurz, breite, hoehe, dpr, handy) {
  const seite = await browser.newPage();
  const fehler = [];
  seite.on('console', (m) => m.type() === 'error' && fehler.push(m.text()));
  seite.on('pageerror', (e) => fehler.push(String(e)));
  await seite.setViewport({ width: breite, height: hoehe, deviceScaleFactor: dpr, isMobile: handy, hasTouch: handy });
  await seite.goto(`${BASIS}/?entwurf`, { waitUntil: 'networkidle0' });
  await seite.evaluate(() => localStorage.clear());
  await seite.reload({ waitUntil: 'networkidle0' });
  await seite.evaluate(() => document.fonts.ready);
  await warte(2200);
  const bilder = [];
  const knips = async (name) => {
    const datei = `${AUS}/${kurz}-${name}.png`;
    await seite.screenshot({ path: datei });
    bilder.push(datei);
  };
  const zu = async (auswahl, versatz = 0) => {
    for (let i = 0; i < 3; i++) {
      await seite.evaluate((a, v) => {
        const el = document.querySelector(a);
        scrollTo(0, el.getBoundingClientRect().top + scrollY + v);
      }, auswahl, versatz);
      await warte(500);
    }
    await warte(900);
  };
  const szene = async (t) => {
    for (let i = 0; i < 2; i++) {
      await seite.evaluate((t) => {
        const l = document.querySelector('#rang-lauf');
        scrollTo(0, l.getBoundingClientRect().top + scrollY + t * (l.offsetHeight - innerHeight));
      }, t);
      await warte(600);
    }
    await warte(1900);
  };
  await knips('1-titel');
  await zu('#drop', -70);
  await knips('2-drop');
  await zu('#raster', 300);
  if (!handy) await seite.hover('.stueck:nth-child(2) .kachel');
  await seite.evaluate(() => document.querySelector('.stueck:nth-child(1) .massknopf').click());
  await warte(1100);
  await knips('3-raster');
  await zu('#geprueft', -70);
  await warte(1800);
  await knips('4-pruef');
  await zu('#rang', -10);
  await knips('5-rang-kopf');
  await szene(0.03);
  await knips('6-bronze');
  await szene(0.5);
  await knips('7-silber');
  await szene(0.97);
  await knips('8-gold');
  await zu('#alarm', -70);
  await knips('9-alarm');
  await seite.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await warte(1500);
  await knips('10-fuss');
  // Tasche mit einem Teil
  await zu('#raster', 0);
  await seite.evaluate(() => document.querySelector('[data-dazu="pirelli"]').click());
  await warte(1400);
  await knips('11-tasche');
  const mass = await seite.evaluate(() => ({
    breite: document.documentElement.scrollWidth,
    fenster: innerWidth,
    hoehe: document.documentElement.scrollHeight,
    ueber: [...document.querySelectorAll('body *')]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.right > innerWidth + 1 && !el.closest('.schein, .band, .tasche, .chips, .kats-reihe, .unterleiste');
      })
      .slice(0, 8)
      .map((el) => `${el.tagName}.${el.className}`),
  }));
  console.log(kurz, JSON.stringify(mass), 'Fehler:', fehler.length ? fehler : 'keine');
  await seite.close();
  return bilder;
}

async function bogen(dateien, spalten, kachelBreite, ziel) {
  const teile = [];
  let x = 0;
  let y = 0;
  let zeilenHoch = 0;
  let gesamtHoch = 0;
  for (let i = 0; i < dateien.length; i++) {
    const buf = await sharp(dateien[i]).resize({ width: kachelBreite }).toBuffer();
    const m = await sharp(buf).metadata();
    if (i % spalten === 0 && i) {
      y += zeilenHoch + 8;
      x = 0;
      zeilenHoch = 0;
    }
    teile.push({ input: buf, left: x, top: y });
    x += kachelBreite + 8;
    zeilenHoch = Math.max(zeilenHoch, m.height);
    gesamtHoch = y + zeilenHoch;
  }
  await sharp({ create: { width: spalten * (kachelBreite + 8), height: gesamtHoch, channels: 3, background: '#777777' } })
    .composite(teile)
    .jpeg({ quality: 84 })
    .toFile(ziel);
}

const d = await lauf('d', 1440, 900, 1, false);
const m = await lauf('m', 390, 760, 2, true);
await browser.close();
await bogen(d.slice(0, 4), 2, 960, 'raw/sheets/lux-d1.jpg');
await bogen(d.slice(4, 8), 2, 960, 'raw/sheets/lux-d2.jpg');
await bogen(d.slice(8), 2, 960, 'raw/sheets/lux-d3.jpg');
await bogen(m.slice(0, 6), 6, 330, 'raw/sheets/lux-m1.jpg');
await bogen(m.slice(6), 5, 330, 'raw/sheets/lux-m2.jpg');
