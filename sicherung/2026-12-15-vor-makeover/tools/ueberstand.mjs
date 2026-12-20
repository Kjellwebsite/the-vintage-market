import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
const s = await b.newPage();
await s.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await s.goto('http://localhost:4932/rechtliches/', { waitUntil: 'domcontentloaded' });
await s.evaluate(() => localStorage.setItem('tvm-mass', JSON.stringify({ brust: 54, laenge: 70, aermel: 64 })));
await s.goto('http://localhost:4932/teil/kapuze?ruhe', { waitUntil: 'domcontentloaded' });
await s.waitForSelector('#pf-tabelle table');
await new Promise((r) => setTimeout(r, 1200));
const r = await s.evaluate(() => {
  const vw = visualViewport.width;

  const breit = [...document.querySelectorAll('body *')].filter((e) => !e.closest('.t-fotos, .t-bilder, figure')).map((e) => [e, e.getBoundingClientRect()]).filter(([e, q]) => q.right > vw + 0.5 && q.width > 0 && !e.closest('.band')).map(([e, q]) => `${e.tagName}.${[...e.classList].join('.')} ${Math.round(q.left)}–${Math.round(q.right)}`).slice(0, 40);
  const k = document.querySelector('.t-kauf');
  const kr = k.getBoundingClientRect();
  const innen = [...k.querySelectorAll('*')].map((e) => [e, e.getBoundingClientRect(), e.scrollWidth, e.clientWidth]).filter(([e, q, sw, cw]) => q.width > 0 && (q.right > kr.right - 1 || sw > cw + 1)).map(([e, q, sw, cw]) => `${e.tagName}.${[...e.classList].join('.')}#${e.id} ${Math.round(q.left)}–${Math.round(q.right)} sw${sw} cw${cw}`).slice(0, 40);
  const eltern = []; let e = k; while (e && e !== document.body) { const q = e.getBoundingClientRect(); eltern.push(`${e.tagName}.${[...e.classList].join('.')} ${Math.round(q.left)}–${Math.round(q.right)} ${getComputedStyle(e).display} gtc:${getComputedStyle(e).gridTemplateColumns}`); e = e.parentElement; }
  return { scroll: document.documentElement.scrollWidth, vw, breit, innen, eltern };
});
console.log(JSON.stringify(r, null, 1));
await s.evaluate(() => localStorage.removeItem('tvm-mass'));
await b.close();
