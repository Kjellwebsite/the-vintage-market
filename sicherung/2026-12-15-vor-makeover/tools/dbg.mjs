import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto('http://localhost:4932/', { waitUntil: 'networkidle0' });
console.log(await page.evaluate(() => { const k = document.querySelector('.massknopf'); const c = getComputedStyle(k); const r = k.getBoundingClientRect(); const d = document.querySelector('.dazu'); const dr = d.getBoundingClientRect(); return JSON.stringify({ display: c.display, pos: c.position, r: [r.x, r.y, r.width, r.height], dazu: [dr.x, dr.y, dr.width, dr.height], w: innerWidth, sw: document.documentElement.scrollWidth }); }));
await browser.close();
