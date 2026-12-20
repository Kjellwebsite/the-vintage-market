// Sucht, was eine Seite seitlich überstehen lässt. Aufruf: node tools/breitmess.mjs <url> [breite]
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--hide-scrollbars'] });
const s = await b.newPage();
await s.setViewport({ width: Number(process.argv[3] ?? 1440), height: 900 });
await s.goto(process.argv[2], { waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 2500));
console.log(await s.evaluate(() => {
  const st = (sel) => { const e = document.querySelector(sel); if (!e) return null; const c = getComputedStyle(e); return `${sel}: ox=${c.overflowX} pos=${c.position} w=${Math.round(e.getBoundingClientRect().width)}`; };
  const w = innerWidth;
  const raus = [...document.querySelectorAll('body *')].filter((e) => { const r = e.getBoundingClientRect(); return r.right > w + 1 && r.width > 0 && !e.closest('.band'); })
    .map((e) => `${e.tagName}.${[...e.classList].join('.')}#${e.id} right=${Math.round(e.getBoundingClientRect().right)} pos=${getComputedStyle(e).position}`);
  return JSON.stringify({ sw: document.documentElement.scrollWidth, w, stile: [st('html'), st('body'), st('.band'), st('.band-spur')], raus: raus.slice(0, 10) }, null, 1);
}));
await b.close();
