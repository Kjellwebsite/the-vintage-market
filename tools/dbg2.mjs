import puppeteer from 'puppeteer-core';
import { readFileSync } from 'node:fs';
const env = Object.fromEntries(readFileSync('server/.env', 'utf8').split('\n').filter((z) => z.includes('=')).map((z) => [z.slice(0, z.indexOf('=')), z.slice(z.indexOf('=') + 1)]));
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--hide-scrollbars'] });
const s = await b.newPage();
await s.setViewport({ width: 390, height: 800, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await s.goto('http://localhost:4932/owner/', { waitUntil: 'networkidle2' });
await s.type('input[name="passwort"]', env.OWNER_PASSWORT);
await s.evaluate(() => document.querySelector('#anmelden button').click());
await s.waitForSelector('.kennzahlen');
await s.evaluate(() => (location.hash = '#bestellungen'));
await new Promise((r) => setTimeout(r, 400));
await s.evaluate(() => document.querySelector('[data-akt="best-filter"][data-f="alle"]').click());
await new Promise((r) => setTimeout(r, 400));
console.log(await s.evaluate(() => {
  const r = (q) => { const e = document.querySelector(q); if (!e) return null; const x = e.getBoundingClientRect(); return [Math.round(x.left), Math.round(x.right), Math.round(x.width)]; };
  return { inner: innerWidth, doc: document.documentElement.scrollWidth, app: r('#app'), inhalt: r('.inhalt'), tafel: r('.tafel.ohne'), tabelle: r('.liste.dicht'), stand: r('.liste.dicht tbody tr .zustand'), mweg: getComputedStyle(document.querySelector('.liste.dicht th.m-weg')).display, vv: visualViewport.width };
}));
await b.close();
