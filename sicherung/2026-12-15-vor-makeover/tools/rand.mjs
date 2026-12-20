// Misst, ob Text über den rechten Fensterrand ragt. node tools/rand.mjs
import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
for (const w of [1920, 1440, 1280, 1100, 1024, 900, 390]) {
  const page = await browser.newPage();
  await page.setViewport({ width: w, height: 900, isMobile: w < 700, hasTouch: w < 700 });
  await page.goto('http://localhost:4932/?ruhe', { waitUntil: 'networkidle0' });
  await new Promise((r) => setTimeout(r, 600));
  const raus = await page.evaluate(() => {
    const aus = [];
    for (const e of document.querySelectorAll('main *, footer *, header *')) {
      if (!e.childNodes.length || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
      if (e.closest('.band, .zug, .kats-reihe, .tasche, .menue, .fuss-wort')) continue;
      const r = e.getBoundingClientRect();
      if (r.width && (r.right > innerWidth + 1 || r.left < -1)) aus.push(`${e.className || e.tagName}:${e.textContent.trim().slice(0, 22)}@${Math.round(r.right)}`);
    }
    return { seite: document.documentElement.scrollWidth, aus: aus.slice(0, 6) };
  });
  console.log(w, JSON.stringify(raus));
  await page.close();
}
await browser.close();
