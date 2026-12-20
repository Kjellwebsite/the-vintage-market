// Das 3D-Logo für den Showcase-Film (14.12.2026), Bild für Bild mit festgelegter Bewegung statt mitgeschnitten:
// so läuft die Drehung ohne Ruckler mit genau 60 Bildern je Sekunde. Szenen: logo (Anfang), ende (Schluss).
// Aufruf: node tools/showcase-logo.mjs [logo|ende] → loop/showcase/logo-60.mp4, ende-60.mp4 (Dev-Server muss laufen)
import puppeteer from 'puppeteer-core';
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
const FPS = 60;
const glatt = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const sanft = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2); // langsam an, langsam aus
const aus = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - (1 - x) ** 4); // schnell an, lange aus
// Haltung je Zeitpunkt: [Drehung, Neigung, Licht] in Grad
const SZENEN = {
  logo: {
    dauer: 6.0,
    fuellung: 0.5,
    lage: (t) => {
      const dreh = 360 * sanft((t - 0.5) / 2.9);
      const wiegen = 4 * Math.sin((t - 3.4) * 1.1) * glatt((t - 3.4) / 0.8);
      return [dreh + wiegen, 3 * Math.sin(t * 0.9) + 1.5, -6 + t * 3];
    },
  },
  ende: {
    dauer: 6.0,
    fuellung: 0.42,
    lage: (t) => {
      // erst schräg im Raum, dann einmal angeworfen, läuft lange aus und steht vorn
      const dreh = -28 + 28 * glatt(t / 0.6) - 360 * aus((t - 0.6) / 3.2);
      return [dreh, 4 * Math.cos(t * 0.8) - 1, 10 - t * 2.5];
    },
  },
};
const nur = process.argv.slice(2);
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars'] });
for (const [name, sz] of Object.entries(SZENEN)) {
  if (nur.length && !nur.includes(name)) continue;
  const ordner = `loop/showcase/${name}-60`;
  rmSync(ordner, { recursive: true, force: true });
  mkdirSync(ordner, { recursive: true });
  const s = await b.newPage();
  await s.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
  await s.goto(`http://localhost:4932/logo-probe.html?wort&zeichen&koerper&fuellung=${sz.fuellung}&winkel=0`, { waitUntil: 'networkidle0' });
  await s.waitForFunction(() => window.fertig === true, { timeout: 60000 });
  const n = Math.round(sz.dauer * FPS);
  for (let i = 0; i < n; i++) {
    const [w, ne, l] = sz.lage(i / FPS);
    await s.evaluate((w, ne, l) => window.logo.setze(w, ne, l), w, ne, l);
    writeFileSync(`${ordner}/${String(i).padStart(5, '0')}.jpg`, await s.screenshot({ type: 'jpeg', quality: 95 }));
  }
  await s.close();
  execFileSync('/opt/homebrew/bin/ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', `${ordner}/%05d.jpg`, '-vf', 'format=yuv420p', '-c:v', 'libx264', '-crf', '14', '-preset', 'slow', `loop/showcase/${name}-60.mp4`]);
  console.log(`${name}: ${n} Bilder`);
}
await b.close();
