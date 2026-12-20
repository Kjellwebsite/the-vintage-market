// Probe des 3D-Logos aus der Wortmarke (13.12.2026): rendert logo-probe.html mit &wort in Titelgröße.
// Aufruf: node tools/logoprobe-wort.mjs [name] [weitere Parameter, z. B. "zeichen&fuellung=0.5&oben=0.12"]
import puppeteer from 'puppeteer-core';
const [name = 'probe', zusatz = 'zeichen&fuellung=0.5'] = process.argv.slice(2);
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars'] });
const s = await b.newPage();
s.on('console', (m) => console.log('Konsole:', m.text()));
s.on('pageerror', (e) => console.log('Seitenfehler:', e.message));
for (const [art, w, h] of [['d', 1440, 810], ['m', 390, 700]]) {
  await s.setViewport({ width: w, height: h, deviceScaleFactor: art === 'm' ? 2 : 1 });
  await s.goto(`http://localhost:4932/logo-probe.html?wort&${zusatz}`, { waitUntil: 'networkidle0' });
  await s.waitForFunction(() => window.fertig === true, { timeout: 60000 });
  await new Promise((r) => setTimeout(r, 300));
  await s.screenshot({ path: `loop/ansicht/logo3d-${name}-${art}.png` });
  console.log(`loop/ansicht/logo3d-${name}-${art}.png`);
}
await b.close();
