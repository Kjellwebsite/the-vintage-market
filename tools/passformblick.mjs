// Aufnahmen der Passform: Teil-Seite ohne und mit eigenen Maßen (Formular, Tabelle, Linien im Foto), Raster mit Urteilen.
// Aufruf: node tools/passformblick.mjs [teil]   → raw/sheets/pf-*.png
import puppeteer from 'puppeteer-core';
const B = 'http://localhost:4932';
const TEIL = process.argv[2] || 'pirelli'; // ein Teil, das gerade frei ist und Maße hat
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
setTimeout(() => {
  console.log('Abbruch nach 150 s');
  process.exit(1);
}, 150_000).unref();
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--hide-scrollbars'] });
const fehler = [];
for (const art of ['d', 'm']) {
  const s = await browser.newPage();
  const handy = art === 'm';
  await s.setViewport(handy ? { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { width: 1440, height: 900, deviceScaleFactor: 1 });
  s.on('pageerror', (e) => fehler.push(`${art}: ${e}`));
  s.on('console', (m) => m.type() === 'error' && !/404|favicon/.test(m.text()) && fehler.push(`${art}: ${m.text()}`));
  // Erst das Maß leeren, dann die Seite laden: Ein Neuladen wartete manchmal ewig auf Ruhe im Netz
  await s.goto(`${B}/rechtliches/`, { waitUntil: 'domcontentloaded' });
  await s.evaluate(() => localStorage.removeItem('tvm-mass'));
  await s.goto(`${B}/teil/${TEIL}?ruhe`, { waitUntil: 'domcontentloaded' });
  await s.waitForSelector('#pf-auf', { timeout: 20000 });
  await warte(900);
  // ohne Maße: Formular öffnen
  await s.evaluate(() => document.querySelector('.t-masse').scrollIntoView({ block: 'start' }));
  await s.click('#pf-auf');
  await warte(500);
  await s.evaluate(() => scrollBy(0, -90));
  await s.screenshot({ path: `raw/sheets/pf-${art}-formular.png` });
  // Maße eintragen und vergleichen
  await s.type('#pf-brust', '54');
  await s.type('#pf-laenge', '70');
  await s.type('#pf-aermel', '64');
  await s.click('#pf-form button[type=submit]');
  await warte(1200);
  await s.evaluate(() => document.querySelector('.t-masse').scrollIntoView({ block: 'start' }));
  await s.evaluate(() => scrollBy(0, -90));
  await warte(300);
  // kein Zeiger und kein Fokus auf dem Link „Mein Maß … Ändern“ (er erscheint dort, wo der Knopf war)
  await s.mouse.move(1, 1);
  await s.evaluate(() => document.activeElement?.blur?.());
  const ueber = await s.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (ueber > 0) fehler.push(`${art}: Teil-Seite mit eigenem Maß ${ueber} px breiter als der Bildschirm`);
  await s.screenshot({ path: `raw/sheets/pf-${art}-tabelle.png` });
  await s.evaluate(() => scrollTo(0, 0));
  await warte(900);
  await s.screenshot({ path: `raw/sheets/pf-${art}-foto.png` });
  // Raster der Startseite mit Urteilen
  await s.goto(`${B}/?ruhe#drop`, { waitUntil: 'domcontentloaded' });
  await s.waitForSelector('.stueck', { timeout: 20000 });
  await warte(1200);
  // die erste Reihe ganz im Bild, mit den Urteilen unter den Kacheln
  await s.evaluate(() => scrollTo(0, document.querySelector('#raster').getBoundingClientRect().top + scrollY - 190));
  await warte(900);
  await s.screenshot({ path: `raw/sheets/pf-${art}-raster.png` });
  await s.click('#mm-auf');
  await warte(900);
  await s.screenshot({ path: `raw/sheets/pf-${art}-raster-formular.png` });
  await s.evaluate(() => localStorage.removeItem('tvm-mass'));
  await s.close();
}
await browser.close();
console.log(fehler.length ? fehler.join('\n') : 'keine Fehler in der Konsole');
