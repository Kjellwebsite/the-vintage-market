// Rendert das 3D-Logo in mehreren Haltungen auf hellem und dunklem Grund zu einem Bogen (raw/sheets/logo-probe.jpg).
// Aufruf: node tools/logoprobe.mjs [winkel,winkel,...]
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';

const winkel = (process.argv[2] || '0,6,-7/3,5/-3/40').split(','); // Winkel/Neigung/Licht
mkdirSync('raw/sheets', { recursive: true });
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars'] });
const s = await browser.newPage();
s.on('pageerror', (e) => console.log('FEHLER', String(e)));
s.on('console', (m) => m.type() === 'error' && console.log('KONSOLE', m.text()));
await s.setViewport({ width: 900, height: 380, deviceScaleFactor: 2 });
const B = 900, H = 380;
const kacheln = [];
for (const [zeile, grund] of [['#ffffff'], ['#0a0a0d']].map((g, i) => [i, g[0]])) {
  for (const [i, w] of winkel.entries()) {
    const [wi, ne = 2, li = 0] = String(w).split('/').map(Number);
    await s.goto(`http://localhost:4932/logo-probe.html?winkel=${wi}&neigung=${ne}&licht=${li}`, { waitUntil: 'networkidle0' });
    await s.waitForFunction(() => window.fertig === true);
    await new Promise((r) => setTimeout(r, 250));
    const png = await sharp(await s.screenshot({ omitBackground: true })).resize({ width: B * 2, height: H * 2, fit: 'cover', position: 'top' }).png().toBuffer();
    // sharp verkleinert vor dem Zusammensetzen, deshalb in zwei Schritten
    const voll = await sharp({ create: { width: B * 2, height: H * 2, channels: 3, background: grund } }).composite([{ input: png }]).png().toBuffer();
    const auf = await sharp(voll).resize({ width: B }).jpeg({ quality: 90 }).toBuffer();
    kacheln.push({ input: auf, left: i * (B + 8), top: zeile * (H + 8) });
  }
}
await browser.close();
await sharp({ create: { width: winkel.length * (B + 8), height: 2 * (H + 8), channels: 3, background: '#888888' } }).composite(kacheln).jpeg({ quality: 88 }).toFile('raw/sheets/logo-probe.jpg');
console.log('raw/sheets/logo-probe.jpg');
