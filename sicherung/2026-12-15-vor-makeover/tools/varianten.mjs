// Nimmt Titel, Drop und Uhr je Variante auf. node tools/varianten.mjs
import puppeteer from 'puppeteer-core'; import fs from 'node:fs';
const dir = 'loop/aufnahmen/farben'; fs.mkdirSync(dir, { recursive: true });
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--hide-scrollbars'] });
const faelle = ['gelb', 'limette', 'mint', 'eisblau', 'flieder', 'pink', 'orange', 'rost', 'salbei', 'kobalt', 'violett', 'weiss'].map((a) => [a, 'breit']);
for (const [w, h, name] of [[1440, 900, 'desk']]) {
  for (const [a, s] of faelle) {
    if (name === 'handy' && a !== 'gelb') continue;
    const page = await browser.newPage();
    await page.setViewport({ width: w, height: h, deviceScaleFactor: name === 'handy' ? 2 : 1, isMobile: w < 700, hasTouch: w < 700 });
    await page.goto(`http://localhost:4932/?akzent=${a}&schrift=${s}&ruhe`, { waitUntil: 'networkidle0' });
    await new Promise((r) => setTimeout(r, 700));
    const breit = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    await page.screenshot({ path: `${dir}/${name}-${a}-${s}-1.png` });
    for (const [i, sel] of [[2, '#drop']]) {
      await page.evaluate((q) => scrollTo(0, document.querySelector(q).getBoundingClientRect().top + scrollY - 52), sel);
      await new Promise((r) => setTimeout(r, 500));
      await page.screenshot({ path: `${dir}/${name}-${a}-${s}-${i}.png` });
    }
    console.log(name, a, s, 'Überstand', breit);
    await page.close();
  }
}
await browser.close();
