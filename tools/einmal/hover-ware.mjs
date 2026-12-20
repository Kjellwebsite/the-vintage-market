// Einmal-Prüfung (19.12.): fährt mit der Maus über das dritte Teil im Raster und hält das Bild fest
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--hide-scrollbars'] });
const p = await b.newPage();
await p.setViewport({ width: 1440, height: 900 });
await p.goto(process.env.BASIS ?? 'http://localhost:4932/', { waitUntil: 'networkidle0' });
await new Promise((r) => setTimeout(r, 1500));
const ware = await p.$('#raster .ware:nth-child(3)');
await ware.evaluate((el) => el.scrollIntoView({ block: 'center' }));
await new Promise((r) => setTimeout(r, 800));
await ware.hover();
await new Promise((r) => setTimeout(r, 2200));
console.log(await ware.evaluate((el) => ({ da: el.querySelector('.w-roh')?.classList.contains('da'), deckt: getComputedStyle(el.querySelector('.w-roh')).opacity })));
await p.screenshot({ path: process.argv[2] });
await b.close();
