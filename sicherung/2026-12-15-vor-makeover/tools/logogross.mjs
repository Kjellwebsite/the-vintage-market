// Das Logo dreimal so groß wie tools/logonah.mjs, für die Suche nach Fehlern: Zeigt sich ein Muster hier im selben Takt
// (in Schrifteinheiten), kommt es aus dem Netz; wird es feiner oder verschwindet es, war es die Abtastung je Bildpunkt.
// Aufruf: node tools/logogross.mjs [winkel] [neigung] [licht] [ziel]
import puppeteer from 'puppeteer-core';
const [w = 0, n = 0, l = 0, ziel = 'raw/sheets/logo-gross.png'] = process.argv.slice(2);
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars'] });
const s = await b.newPage();
s.on('pageerror', (e) => console.log('FEHLER', String(e)));
s.on('console', (m) => m.type() === 'error' && !/404/.test(m.text()) && console.log('KONSOLE', m.text()));
await s.setViewport({ width: 3840, height: 1260, deviceScaleFactor: 2 });
await s.goto(`http://localhost:4932/logo-probe.html?winkel=${w}&neigung=${n}&licht=${l}&fuellung=0.86`, { waitUntil: 'networkidle0' });
await s.waitForFunction(() => window.fertig === true);
await new Promise((r) => setTimeout(r, 400));
await s.evaluate(() => (document.body.style.background = '#0a0a0c'));
await s.screenshot({ path: ziel });
await b.close();
console.log(ziel);
