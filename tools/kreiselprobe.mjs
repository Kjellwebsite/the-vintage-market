// Probe des Kopf-Logos (Kreisel, seit 15.12.): Standbilder über eine Umdrehung, auf Weiß und auf Schwarz, als Bogen.
// Aufruf: node tools/kreiselprobe.mjs [tiefe] [neigung] [ausgabe.png]
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
const [TIEFE = '220', NEIG = '12', AUS = 'loop/kreisel-probe.png'] = process.argv.slice(2);
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage();
await p.setViewport({ width: 300, height: 130, deviceScaleFactor: 2 });
await p.goto(`http://localhost:4932/logo-probe.html?wort&kreisel=3.6&tiefe=${TIEFE}&winkel=0&neigung=${NEIG}&fuellung=0.62`, { waitUntil: 'networkidle0' });
await p.waitForFunction('window.fertig === true', { timeout: 30000 });
const bilder = [];
for (const grund of ['#ffffff', '#0b0b0c']) {
  await p.evaluate((g) => (document.body.style.background = g), grund);
  for (const w of [0, 25, 55, 80, 100, 135, 180, 230, 290]) {
    await p.evaluate((w, n) => window.logo.setze(w, n, 0), w, +NEIG);
    bilder.push(await p.screenshot({ type: 'png' }));
  }
}
await b.close();
const W = 600, H = 260;
await sharp({ create: { width: W * 9, height: H * 2, channels: 3, background: '#888' } })
  .composite(bilder.map((input, i) => ({ input, left: (i % 9) * W, top: Math.floor(i / 9) * H })))
  .png().toFile(AUS);
console.log(AUS);
