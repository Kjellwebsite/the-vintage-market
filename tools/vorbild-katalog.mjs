// Nimmt den Katalog von 6PM auf (Desktop und Handy). node tools/vorbild-katalog.mjs
import puppeteer from 'puppeteer-core'; import fs from 'node:fs';
fs.mkdirSync('bar/katalog', { recursive: true });
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--hide-scrollbars'] });
for (const [name, w, h, dpr] of [['desk', 1440, 900, 1], ['handy', 390, 844, 2]]) {
  const page = await browser.newPage();
  await page.setViewport({ width: w, height: h, deviceScaleFactor: dpr, isMobile: w < 700, hasTouch: w < 700 });
  await page.setUserAgent(w < 700 ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1' : 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36');
  await page.goto('https://www.6pmseason.com/collections/all', { waitUntil: 'networkidle2', timeout: 60000 }).catch((e) => console.log('Ladefehler', String(e).slice(0, 80)));
  await new Promise((r) => setTimeout(r, 3000));
  const raeume = () => page.evaluate(() => { for (const e of document.querySelectorAll('body *')) { const c = getComputedStyle(e); if (c.position !== 'fixed') continue; const r = e.getBoundingClientRect(); const kopf = r.top <= 60 && r.height < 160 && r.width > innerWidth * 0.8; if (!kopf && r.width * r.height > 40000) e.style.setProperty('display', 'none', 'important'); } document.documentElement.style.overflow = 'auto'; document.body.style.overflow = 'auto'; });
  await raeume();
  for (const [i, y] of [[1, 0], [2, h * 0.9], [3, h * 1.8]]) { await page.evaluate((t) => scrollTo(0, t), y); await new Promise((r) => setTimeout(r, 1500)); await raeume(); await page.screenshot({ path: `bar/katalog/${name}-${i}.png` }); }
  const m = await page.evaluate(() => {
    const k = document.querySelector('[class*=product-card], [class*=card-wrapper], .grid__item, li[class*=product]');
    const img = k?.querySelector('img'); const r = k?.getBoundingClientRect(); const ir = img?.getBoundingClientRect();
    const texte = k ? [...k.querySelectorAll('*')].filter((e) => e.children.length === 0 && e.textContent.trim()).slice(0, 8).map((e) => { const c = getComputedStyle(e); return [e.textContent.trim().slice(0, 30), c.fontSize, c.fontWeight, c.textTransform, c.color, c.textAlign].join('|'); }) : [];
    const raster = k?.parentElement ? getComputedStyle(k.parentElement) : null;
    return { titel: document.title, url: location.href, karte: r ? [Math.round(r.width), Math.round(r.height)] : null, bild: ir ? [Math.round(ir.width), Math.round(ir.height)] : null, texte, spalten: raster?.gridTemplateColumns, luecke: raster?.gap, grund: getComputedStyle(document.body).backgroundColor, kartenGrund: k ? getComputedStyle(k).backgroundColor : null, bildGrund: img ? getComputedStyle(img.parentElement).backgroundColor : null, schrift: getComputedStyle(document.body).fontFamily.slice(0, 40) };
  });
  console.log(name, JSON.stringify(m));
  await page.close();
}
await browser.close();
