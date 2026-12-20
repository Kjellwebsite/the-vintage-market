// Misst, welche Schriftgröße die Wortmarke randlos füllt (für die Vorgabe im Stil, damit nichts springt).
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
for (const [w, h] of [[1440, 900], [1280, 720], [1920, 1080], [390, 760]]) {
  const s = await b.newPage();
  await s.setViewport({ width: w, height: h });
  await s.goto('http://localhost:4932/?ruhe', { waitUntil: 'networkidle0' });
  await s.evaluate(() => document.fonts.ready);
  await new Promise((r) => setTimeout(r, 600));
  const px = await s.evaluate(() => parseFloat(document.documentElement.style.getPropertyValue('--h1')));
  const knopf = await s.evaluate(() => ['.titel-satz', '.titel-fuss .knopf', '.lage'].map((q) => { const r = document.querySelector(q).getBoundingClientRect(); return Math.round(r.top + r.height / 2); }));
  console.log(w, 'px', px, 'vw', ((px / w) * 100).toFixed(3), 'Mitten', knopf);
  await s.close();
}
await b.close();
