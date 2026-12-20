// Probe: steht der Pin der Auslage, und schiebt das Mausrad den Zug? (Fehlersuche 11.12.2026)
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
const s = await b.newPage();
s.on('pageerror', (e) => console.log('Seitenfehler:', e.message));
s.on('console', (m) => m.type() === 'error' && console.log('Konsole:', m.text()));
await s.setViewport({ width: 1440, height: 900 });
await s.goto('http://localhost:4932/', { waitUntil: 'networkidle0' });
const lies = () => s.evaluate(() => { const sp = document.querySelector('.pin-spacer'); const a = document.querySelector('#auslage'); return { spacer: sp ? sp.offsetHeight : null, aTop: Math.round(a.getBoundingClientRect().top + scrollY), docH: document.documentElement.scrollHeight, zugW: document.querySelector('#al-zug').scrollWidth, teile: document.querySelectorAll('.al-teil').length, pos: getComputedStyle(a).position }; });
for (const t of [0, 1000, 3000]) { await new Promise(r => setTimeout(r, t)); console.log(t, JSON.stringify(await lies())); }
await s.mouse.move(700, 450);
for (let i = 0; i < 40; i++) { await s.mouse.wheel({ deltaY: 60 }); await new Promise(r => setTimeout(r, 22)); }
await new Promise(r => setTimeout(r, 1500));
console.log('nach Rad', JSON.stringify(await lies()), await s.evaluate(() => [scrollY, getComputedStyle(document.querySelector('#al-zug')).transform]));
await b.close();
