// Handy-Aufnahmen von Kopf, Titel und Rang-Abschnitt in einem Bogen. Aufruf: node tools/handyblick.mjs [breite] [hoehe]
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';

const B = Number(process.argv[2] || 375);
const H = Number(process.argv[3] || 812);
const AUS = 'loop/aufnahmen/handy';
mkdirSync(AUS, { recursive: true });
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars'] });
const seite = await browser.newPage();
await seite.setViewport({ width: B, height: H, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await seite.goto('http://localhost:4932/', { waitUntil: 'networkidle0' });
await seite.evaluate(() => localStorage.clear());
await seite.reload({ waitUntil: 'networkidle0' });
await seite.evaluate(() => document.fonts.ready);
await warte(2500);
const bilder = [];
const knips = async (name) => {
  await seite.screenshot({ path: `${AUS}/${name}.png` });
  bilder.push(`${AUS}/${name}.png`);
};
const zu = async (auswahl, versatz = 0) => {
  for (let i = 0; i < 3; i++) {
    await seite.evaluate((a, v) => scrollTo(0, document.querySelector(a).getBoundingClientRect().top + scrollY + v), auswahl, versatz);
    await warte(450);
  }
  await warte(900);
};
const szene = async (t) => {
  for (let i = 0; i < 2; i++) {
    await seite.evaluate((t) => {
      const l = document.querySelector('#rang-lauf');
      scrollTo(0, l.getBoundingClientRect().top + scrollY + t * (l.offsetHeight - innerHeight));
    }, t);
    await warte(500);
  }
  await warte(1800);
};
await knips('1-titel');
await zu('#drop', -56);
await knips('2-drop');
await zu('#rang', -70);
await knips('3-rang-kopf');
await szene(0.03);
await knips('4-bronze');
await szene(0.3);
await knips('5-silber-laeuft');
await szene(0.5);
await knips('6-silber');
await szene(0.97);
await knips('7-gold');
await browser.close();

const k = 400;
const teile = [];
let hoch = 0;
for (let i = 0; i < bilder.length; i++) {
  const buf = await sharp(bilder[i]).resize({ width: k }).toBuffer();
  hoch = (await sharp(buf).metadata()).height;
  teile.push({ input: buf, left: i * (k + 8), top: 0 });
}
await sharp({ create: { width: bilder.length * (k + 8), height: hoch, channels: 3, background: '#777777' } }).composite(teile).jpeg({ quality: 86 }).toFile('raw/sheets/handyblick.jpg');
