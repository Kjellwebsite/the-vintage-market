import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--hide-scrollbars', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
for (const [w, h] of [[1440, 900], [800, 1027], [390, 844]]) {
  const page = await browser.newPage();
  await page.setViewport({ width: w, height: h, isMobile: w < 700, hasTouch: w < 700 });
  await page.goto('http://localhost:4932/?entwurf#rang', { waitUntil: 'networkidle0' });
  await new Promise((r) => setTimeout(r, 4500));
  console.log(w, await page.evaluate(() => JSON.stringify({ y: Math.round(document.querySelector('#rang').getBoundingClientRect().top), mit3d: document.querySelector('#rang-raster').classList.contains('mit3d'), bilder: window.__rang3d?.bilder ?? 0, steuerung: !document.querySelector('.rang-entwurf').hidden })));
  if (w === 800) await page.screenshot({ path: 'loop/aufnahmen/r10/panel-rang.png' });
  await page.close();
}
await browser.close();
