// Blendet nacheinander Teile der Seite aus und misst, wann der seitliche Überstand verschwindet. Aufruf: node tools/breitsuche.mjs <url>
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--hide-scrollbars'] });
const s = await b.newPage();
await s.setViewport({ width: 1440, height: 900 });
await s.goto(process.argv[2], { waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 2500));
console.log(await s.evaluate(() => {
  const sw = () => document.documentElement.scrollWidth;
  const aus = [];
  const tief = (el, stufe) => {
    for (const k of el.children) {
      const alt = k.style.display;
      k.style.display = 'none';
      const w = sw();
      k.style.display = alt;
      if (w <= innerWidth) { aus.push(`${'  '.repeat(stufe)}${k.tagName}.${[...k.classList].join('.')}#${k.id} (ohne: ${w})`); if (stufe < 6) tief(k, stufe + 1); }
    }
  };
  tief(document.body, 0);
  return `mit allem: ${sw()}\n` + aus.join('\n');
}));
await b.close();
