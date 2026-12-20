// Film der Startseite mit Bewegung (Desktop 1440×900 und Handy 390×844), zum Zeigen für Kjell.
// Desktop: mit dem Mausrad durch die ganze Seite (Lenis, Auslage, Rang-Szene laufen echt).
// Handy: Titel, dann die Auslage seitlich durchwischen, dann weiter nach unten.
// Aufruf: node tools/film.mjs  → loop/ansicht/film-d.mp4, film-m.mp4 (braucht ffmpeg)
import puppeteer from 'puppeteer-core';
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';

const warte = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--hide-scrollbars'] });
const nur = process.env.NUR;

for (const [art, w, h, m] of [['d', 1440, 900, false], ['m', 390, 844, true]]) {
  if (nur && nur !== art) continue;
  const s = await b.newPage();
  s.on('pageerror', (e) => console.log('Seitenfehler:', e.message));
  await s.setViewport({ width: w, height: h, deviceScaleFactor: 1, isMobile: m, hasTouch: m });
  await s.goto('http://localhost:4932/', { waitUntil: 'networkidle0' });
  await s.evaluate(() => document.fonts.ready);
  await warte(600);
  const roh = `loop/ansicht/film-${art}.webm`;
  const rec = await s.screencast({ path: roh });
  await warte(2200); // Titel mit Film
  if (!m) {
    const ende = await s.evaluate(() => document.querySelector('#fragen').getBoundingClientRect().top + scrollY);
    await s.mouse.move(w / 2, h / 2);
    let y = 0;
    while (y < ende) {
      await s.mouse.wheel({ deltaY: 42 });
      y = await s.evaluate(() => scrollY);
      await warte(22);
    }
    await warte(1500);
  } else {
    // bis zur Auslage
    const al = await s.evaluate(() => document.querySelector('#auslage').getBoundingClientRect().top + scrollY - 60);
    for (let y = 0; y <= al; y += 24) {
      await s.evaluate((y) => scrollTo(0, y), y);
      await warte(16);
    }
    await warte(700);
    // die Auslage seitlich durchwischen, Teil für Teil
    const n = await s.evaluate(() => document.querySelectorAll('.al-teil').length);
    for (let i = 0; i < n; i++) {
      await s.evaluate(() => {
        const z = document.querySelector('#al-zug');
        z.scrollBy({ left: document.querySelector('.al-teil').offsetWidth, behavior: 'smooth' });
      });
      await warte(1100);
    }
    // weiter nach unten bis zu den Fragen
    const start = await s.evaluate(() => scrollY);
    const ende = await s.evaluate(() => document.querySelector('#fragen').getBoundingClientRect().top + scrollY);
    for (let y = start; y <= ende; y += 26) {
      await s.evaluate((y) => scrollTo(0, y), y);
      await warte(16);
    }
    await warte(1200);
  }
  await rec.stop();
  const mp4 = `loop/ansicht/film-${art}.mp4`;
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', roh, '-vf', `fps=30,scale=${m ? 390 : 1280}:-2`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '22', '-movflags', '+faststart', mp4]);
  console.log(mp4);
  await s.close();
}
await b.close();
