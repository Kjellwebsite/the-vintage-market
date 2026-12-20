// Ein großes Bild des Logos zur Sichtprüfung. Aufruf: node tools/logonah.mjs [winkel] [neigung] [licht] [ziel]
import puppeteer from 'puppeteer-core';
const [w = 0, n = 0, l = 0, ziel = 'raw/sheets/logo-nah.png'] = process.argv.slice(2);
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars'] });
const s = await b.newPage();
s.on('pageerror', (e) => console.log('FEHLER', String(e)));
s.on('console', (m) => m.type() === 'error' && !/404/.test(m.text()) && console.log('KONSOLE', m.text()));
await s.setViewport({ width: 1280, height: 420, deviceScaleFactor: 2 });
await s.goto(`http://localhost:4932/logo-probe.html?winkel=${w}&neigung=${n}&licht=${l}&fuellung=0.86`, { waitUntil: 'networkidle0' });
await s.waitForFunction(() => window.fertig === true);
await new Promise((r) => setTimeout(r, 300));
await s.evaluate(() => (document.body.style.background = '#0a0a0c'));
await s.screenshot({ path: ziel });
await b.close();
console.log(ziel);
