// Klickt das Rang-System durch: Kauf zählt, Rabatt, Reservierung, Early Access. node tools/rangprobe.mjs <ordner>
import puppeteer from 'puppeteer-core'; import fs from 'node:fs';
const dir = process.argv[2] || 'loop/aufnahmen/rang'; fs.mkdirSync(dir, { recursive: true });
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--hide-scrollbars', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
const page = await browser.newPage();
const fehler = [];
page.on('pageerror', (e) => fehler.push(String(e)));
page.on('console', (m) => m.type() === 'error' && fehler.push(m.text()));
await page.setViewport({ width: 1440, height: 900 });
await page.goto('http://localhost:4932/', { waitUntil: 'networkidle0' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle0' });
const zu = async (sel) => { for (let i = 0; i < 3; i++) { await page.evaluate((s) => scrollTo(0, document.querySelector(s).getBoundingClientRect().top + scrollY - 60), sel); await warte(700); } };
const lese = () => page.evaluate(() => ({ kopf: document.querySelector('#kopf-rang').textContent, kaeufe: localStorage.getItem('tvm-kaeufe'), verkauft: [...document.querySelectorAll('.stueck.verkauft')].map((e) => e.dataset.id), preis2: document.querySelector('.stueck:nth-child(2) [data-preis]').textContent, summe: document.querySelector('#tasche-summe').textContent, rabatt: document.querySelector('#tasche-rabatt').hidden ? '' : document.querySelector('#tasche-rabatt').textContent, hinweis: document.querySelector('#tasche-hinweis').textContent }));
const erg = {};
// Zwei Käufe über die Kasse: erster Kauf Bronze, zweiter macht Silber
await zu('#drop');
for (const n of [1, 2]) {
  await page.hover(`.stueck:nth-child(${n}) .kachel`); await warte(500);
  await page.click(`.stueck:nth-child(${n}) .dazu`); await warte(1400);
  if (n === 1) await page.screenshot({ path: `${dir}/k1-tasche-bronze.png` });
  await page.click('#kasse'); await warte(500);
  erg[`nachKauf${n}`] = await lese();
  if (n === 2) await page.screenshot({ path: `${dir}/k2-kauf-silber.png` });
  await page.keyboard.press('Escape'); await warte(700);
}
// Silber: Preis mit Abzug, Tasche zeigt den Nachlass
await page.hover('.stueck:nth-child(3) .kachel'); await warte(500);
await page.click('.stueck:nth-child(3) .dazu'); await warte(1400);
erg.silberTasche = await lese();
await page.screenshot({ path: `${dir}/k3-tasche-silber.png` });
await page.click('[data-weg]'); await page.keyboard.press('Escape'); await warte(700);
await page.mouse.move(700, 30); await warte(600);
await page.screenshot({ path: `${dir}/k4-raster-silber.png` });
// Gold: Käufe im Entwurf hochsetzen, dann reservieren
await zu('#rang');
for (let i = 0; i < 3; i++) await page.evaluate(() => document.querySelector('#kauf-plus').click());
await warte(1800);
await page.screenshot({ path: `${dir}/k5-rang-gold.png` });
await zu('#drop');
await page.hover('.stueck:nth-child(4) .kachel'); await warte(600);
await page.screenshot({ path: `${dir}/k6-gold-reservieren.png` });
await page.click('.stueck:nth-child(4) .halte'); await warte(600);
erg.gold = await page.evaluate(() => ({ halt: localStorage.getItem('tvm-reserviert'), zeile: document.querySelector('.stueck:nth-child(4) [data-halt]').textContent, andereKnoepfe: [...document.querySelectorAll('[data-halte]')].filter((b) => !b.hidden).length, stand: document.querySelector('#rang-stand').textContent, wann: document.querySelector('#alarm-wann').textContent, alarm: document.querySelector('#alarm-h').textContent }));
await page.mouse.move(700, 30); await warte(600);
await page.screenshot({ path: `${dir}/k7-gold-reserviert.png` });
await zu('#alarm');
await page.screenshot({ path: `${dir}/k8-alarm-gold.png` });
// Bleibt nach dem Neuladen
await page.reload({ waitUntil: 'networkidle0' }); await warte(800);
erg.nachNeuladen = await page.evaluate(() => ({ kopf: document.querySelector('#kopf-rang').textContent, verkauft: document.querySelectorAll('.stueck.verkauft').length }));
// Handy: Silber-Preise, Nachlass in der Tasche, Gold-Reservierung, Uhr
{
  const h = await browser.newPage();
  h.on('pageerror', (e) => fehler.push('handy ' + String(e)));
  await h.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await h.goto('http://localhost:4932/', { waitUntil: 'networkidle0' });
  await h.evaluate(() => { localStorage.clear(); localStorage.setItem('tvm-kaeufe', '2'); });
  await h.reload({ waitUntil: 'networkidle0' });
  const hin = async (sel, ab = 60) => { for (let i = 0; i < 3; i++) { await h.evaluate((s, a) => scrollTo(0, document.querySelector(s).getBoundingClientRect().top + scrollY - a), sel, ab); await warte(600); } };
  await h.screenshot({ path: `${dir}/m1-kopf-silber.png` });
  await hin('#raster', 70);
  await h.screenshot({ path: `${dir}/m2-raster-silber.png` });
  await h.tap('.stueck:nth-child(1) .dazu'); await warte(1500);
  await h.screenshot({ path: `${dir}/m3-tasche-silber.png` });
  erg.handySilber = await h.evaluate(() => ({ kopf: document.querySelector('#handy-rang').textContent, liste: document.querySelector('#tasche-liste .p').textContent, rabatt: document.querySelector('#tasche-rabatt').textContent, summe: document.querySelector('#tasche-summe').textContent }));
  await h.tap('#tasche-zu'); await warte(700);
  await h.evaluate(() => { localStorage.setItem('tvm-kaeufe', '5'); localStorage.setItem('tvm-tasche', '[]'); });
  await h.reload({ waitUntil: 'networkidle0' });
  await hin('#raster', 70);
  await h.screenshot({ path: `${dir}/m4-raster-gold.png` });
  await h.evaluate(() => document.querySelector('.stueck:nth-child(2) .halte-unten').scrollIntoView({ block: 'center' })); await warte(500);
  await h.screenshot({ path: `${dir}/m4b-gold-knopf.png` });
  await h.tap('.stueck:nth-child(2) .halte-unten'); await warte(700);
  await h.screenshot({ path: `${dir}/m5-gold-reserviert.png` });
  await hin('#alarm', 300);
  await h.screenshot({ path: `${dir}/m6-alarm-gold.png` });
  await h.evaluate(() => scrollTo(0, 0)); await warte(300);
  await h.tap('#menue-auf'); await warte(900);
  await h.screenshot({ path: `${dir}/m7-menue.png` });
  erg.handyMenue = await h.evaluate(() => [...document.querySelectorAll('#menue a')].map((a) => [a.textContent, Math.round(a.getBoundingClientRect().right)]));
  erg.handyBreit = await h.evaluate(() => document.documentElement.scrollWidth);
  await h.close();
}
erg.fehler = fehler;
console.log(JSON.stringify(erg, null, 1));
await browser.close();
