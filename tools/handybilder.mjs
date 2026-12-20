// Zwölf Handy-Ansichten der aktuellen Fassung, als Einzelbilder und in zwei Bögen. Aufruf: node tools/handybilder.mjs
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';

const AUS = 'loop/aufnahmen/handybilder';
mkdirSync(AUS, { recursive: true });
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--autoplay-policy=no-user-gesture-required'] });
const s = await browser.newPage();
await s.setViewport({ width: 390, height: 800, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await s.goto('http://localhost:4932/', { waitUntil: 'networkidle2' });
await s.evaluate(() => localStorage.clear());
await s.reload({ waitUntil: 'networkidle2' });
await s.evaluate(() => document.fonts.ready);
await warte(3500);
const bilder = [];
const knips = async (name) => {
  await s.screenshot({ path: `${AUS}/${name}.png` });
  bilder.push(`${AUS}/${name}.png`);
};
const zu = async (auswahl, versatz = 0) => {
  for (let i = 0; i < 3; i++) {
    await s.evaluate((a, v) => scrollTo(0, document.querySelector(a).getBoundingClientRect().top + scrollY + v), auswahl, versatz);
    await warte(450);
  }
  await warte(900);
};
const szene = async (t) => {
  for (let i = 0; i < 2; i++) {
    await s.evaluate((t) => {
      const l = document.querySelector('#rang-lauf');
      scrollTo(0, l.getBoundingClientRect().top + scrollY + t * (l.offsetHeight - innerHeight));
    }, t);
    await warte(500);
  }
  await warte(1800);
};
await knips('01-titel');
await zu('#drop', -56);
await knips('02-drop');
await zu('#raster', 40);
await knips('03-raster');
await zu('#kategorien', -64);
await knips('04-kategorien');
await zu('#geprueft', -56);
await warte(1800);
await knips('05-geprueft');
await zu('#rang', -64);
await knips('06-rang-kopf');
await szene(0.03);
await knips('07-bronze');
await szene(0.5);
await knips('08-silber');
await szene(0.97);
await knips('09-gold');
await zu('#alarm', -64);
await knips('10-alarm');
await zu('#raster', 40);
await s.evaluate(() => document.querySelector('[data-dazu="pirelli"]').click());
await warte(1400);
await knips('11-tasche');
await s.evaluate(() => document.querySelector('#tasche-zu').click());
await warte(700);
await s.click('#menue-auf');
await warte(700);
await knips('12-menue');
await browser.close();

for (const [nr, teil] of [[1, bilder.slice(0, 6)], [2, bilder.slice(6)]]) {
  const k = 390;
  const stuecke = [];
  let hoch = 0;
  for (let i = 0; i < teil.length; i++) {
    const buf = await sharp(teil[i]).resize({ width: k }).toBuffer();
    hoch = (await sharp(buf).metadata()).height;
    stuecke.push({ input: buf, left: i * (k + 10), top: 0 });
  }
  await sharp({ create: { width: teil.length * (k + 10) - 10, height: hoch, channels: 3, background: '#8a8a8a' } }).composite(stuecke).jpeg({ quality: 88 }).toFile(`raw/sheets/handy-${nr}.jpg`);
}
console.log('fertig', bilder.length);
