// Sucht am Handy (390 px) im Dashboard Elemente, die über den Bildschirm ragen. Aufruf: node tools/ownerbreite.mjs
import puppeteer from 'puppeteer-core';
import { readFileSync } from 'node:fs';
const env = Object.fromEntries(readFileSync('/Users/kjell/fundus/server/.env','utf8').split('\n').filter((z)=>z.includes('=')).map((z)=>[z.slice(0,z.indexOf('=')),z.slice(z.indexOf('=')+1)]));
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
const s = await b.newPage();
await s.setViewport({ width: 390, height: 800, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
await s.goto('http://localhost:4932/owner/', { waitUntil: 'networkidle0' });
await s.waitForSelector('input[name="passwort"]');
await s.type('input[name="passwort"]', env.OWNER_PASSWORT);
await s.evaluate(() => document.querySelector('#anmelden button').click());
await new Promise((r) => setTimeout(r, 2000));
console.log('Anmeldung:', await s.evaluate(() => document.querySelector('#anmelden')?.innerText.replace(/\s+/g, ' ').slice(0, 200) ?? 'weg'));
await s.waitForSelector('.kennzahlen', { timeout: 15000 });
await new Promise((r) => setTimeout(r, 1500));
console.log('angemeldet:', await s.evaluate(() => !document.querySelector('#anmelden')));
for (const h of ['#bestellungen', '#bestellungen+alle', '#uebersicht', '#teile', '#kunden', '#drops']) {
  await s.goto('http://localhost:4932/owner/' + h.split('+')[0], { waitUntil: 'networkidle0' });
  await new Promise((r) => setTimeout(r, 900));
  if (h.endsWith('+alle')) { await s.evaluate(() => (location.hash = '#drops')); await new Promise((r) => setTimeout(r, 400)); await s.evaluate(() => (location.hash = '#bestellungen')); await s.waitForSelector('[data-akt="best-filter"][data-f="alle"]'); await s.evaluate(() => document.querySelector('[data-akt="best-filter"][data-f="alle"]').click()); await new Promise((r) => setTimeout(r, 400)); }
  const r = await s.evaluate(() => {
    const W = document.documentElement.clientWidth;
    const out = [];
    for (const el of document.querySelectorAll('body *')) {
      const q = el.getBoundingClientRect();
      if (q.right > W + 1 && q.width > 0) {
        let p = el.parentElement, clipped = false;
        while (p) { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'hidden' || o === 'scroll' || o === 'clip') { clipped = true; break; } p = p.parentElement; }
        if (!clipped) out.push(`${el.tagName.toLowerCase()}.${[...el.classList].join('.')} r=${Math.round(q.right)} w=${Math.round(q.width)}`);
      }
    }
    const spalten = [...(document.querySelector('.liste tbody tr')?.children ?? [])].filter((td) => td.getBoundingClientRect().width).map((td) => `${Math.round(td.getBoundingClientRect().width)}:${td.textContent.trim().slice(0, 18)}`);
    return { sw: document.documentElement.scrollWidth, W, out: out.slice(0, 3), spalten };
  });
  console.log(h, JSON.stringify(r));
}
await b.close();
