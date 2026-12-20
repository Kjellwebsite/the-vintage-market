// Probe: Hält der Kopflos-Browser die Seite für „ruhig“? (Fehlersuche 11.12.2026)
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
const s = await b.newPage();
s.on('console', (m) => m.type() === 'error' && console.log('Konsole:', m.text(), m.stackTrace()[0]?.url, m.stackTrace()[0]?.lineNumber));
await s.setViewport({ width: 1440, height: 900 });
await s.goto('http://localhost:4932/', { waitUntil: 'networkidle0' });
console.log(await s.evaluate(() => ({ ohneLaden: document.documentElement.classList.contains('ohne-laden'), stand: document.querySelector('#drop-stand').textContent, stuecke: document.querySelectorAll('.stueck').length, ruheKlasse: document.documentElement.classList.contains('ruhe'), reduce: matchMedia('(prefers-reduced-motion: reduce)').matches, lenis: document.documentElement.classList.contains('lenis'), url: location.href })));
await b.close();
