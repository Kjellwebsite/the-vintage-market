// Aufnahmen MIT Bewegung (ohne ?ruhe) an bestimmten Stellen der Seite, für den Umbau vom 10.12.2026.
// Aufruf: node tools/stelle.mjs <pfad> <name> <stelle>...  Stelle: Selektor, optional +Pixel (z. B. "#auslage+1200")
// Ausgabe: loop/ansicht/<name>-<i>-d.jpg (1440×900) und -m.jpg (390×844)
import puppeteer from 'puppeteer-core';
import { mkdirSync } from 'node:fs';

const [pfad = '/', name = 'blick', ...stellen] = process.argv.slice(2);
const AUS = 'loop/ansicht';
mkdirSync(AUS, { recursive: true });
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
const nur = process.env.NUR; // "d" oder "m"
for (const [art, w, h, m] of [['d', 1440, 900, false], ['m', 390, 844, true]]) {
  if (nur && nur !== art) continue;
  const s = await b.newPage();
  s.on('pageerror', (e) => console.log('Seitenfehler:', e.message));
  await s.setViewport({ width: w, height: h, deviceScaleFactor: 1, isMobile: m, hasTouch: m });
  await s.goto(`http://localhost:4932${pfad}`, { waitUntil: 'networkidle0' });
  await warte(1500);
  let i = 0;
  for (const stelle of stellen.length ? stellen : ['body']) {
    // „~Selektor“: an der jetzigen Stelle bleiben, Zeiger auf das Element (Hover-Zustand), dann aufnehmen
    if (stelle.startsWith('~')) {
      const el = await s.$(stelle.slice(1));
      if (el) {
        const r = await el.boundingBox();
        await s.mouse.move(r.x + r.width * 0.3, r.y + r.height * 0.35, { steps: 8 });
        await warte(1400);
      }
      const datei = `${AUS}/${name}-${i}-${art}.jpg`;
      await s.screenshot({ path: datei, quality: 84, type: 'jpeg' });
      console.log(datei, 'hover', stelle.slice(1));
      i++;
      continue;
    }
    const [sel, plus = '0'] = stelle.split('+');
    // in Schritten hinrollen, damit ScrollTrigger und Lenis mitkommen
    const ziel = await s.evaluate((sel, plus) => {
      const el = document.querySelector(sel);
      return el ? el.getBoundingClientRect().top + scrollY + Number(plus) : 0;
    }, sel, plus);
    let y = await s.evaluate(() => scrollY);
    const schritt = Math.sign(ziel - y) * 300;
    while (Math.abs(ziel - y) > 300) {
      y += schritt;
      await s.evaluate((y) => scrollTo(0, y), y);
      await warte(40);
    }
    await s.evaluate((y) => scrollTo(0, y), ziel);
    await warte(1600);
    const datei = `${AUS}/${name}-${i}-${art}.jpg`;
    await s.screenshot({ path: datei, quality: 84, type: 'jpeg' });
    console.log(datei, Math.round(ziel));
    i++;
  }
  await s.close();
}
await b.close();
