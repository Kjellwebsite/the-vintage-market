// ninesixfits rollt nur per Mausrad: eigene Aufnahme. node tools/vorbild-a.mjs
import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--hide-scrollbars'] });
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
await page.setUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36');
await page.goto('https://ninesixfits.com/en', { waitUntil: 'networkidle2', timeout: 45000 }).catch(() => {});
await new Promise((r) => setTimeout(r, 6000));
const raeume = () => page.evaluate(() => {
  for (const e of document.querySelectorAll('body *')) {
    const c = getComputedStyle(e);
    if (c.position !== 'fixed') continue;
    const r = e.getBoundingClientRect();
    const kopf = r.top <= 60 && r.height < 140 && r.width > innerWidth * 0.8;
    if (!kopf && r.width * r.height > 60000) e.style.setProperty('display', 'none', 'important');
  }
  for (const e of [document.documentElement, document.body]) { e.style.setProperty('overflow', 'visible', 'important'); e.style.setProperty('position', 'static', 'important'); e.style.setProperty('height', 'auto', 'important'); }
  return { y: scrollY, h: document.documentElement.scrollHeight, klassen: document.documentElement.className + ' | ' + document.body.className };
});
console.log(await raeume());
await page.mouse.move(700, 500);
let i = 0;
for (const y of [0, 820, 1500, 2300, 3100]) {
  await page.evaluate((t) => { scrollTo(0, t); document.scrollingElement.scrollTop = t; }, y);
  let ist = await page.evaluate(() => scrollY);
  if (Math.abs(ist - y) > 50) { await page.mouse.wheel({ deltaY: y - ist }); await new Promise((r) => setTimeout(r, 900)); ist = await page.evaluate(() => scrollY); }
  await raeume();
  await new Promise((r) => setTimeout(r, 1500));
  await page.screenshot({ path: `bar/aufnahmen/a-${++i}.png` });
  console.log(y, '->', ist);
}
await browser.close();
