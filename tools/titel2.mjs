// Nimmt das zweite Titelbild auf (nach dem ersten Wechsel). node tools/titel2.mjs <ziel.png>
import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--hide-scrollbars'] });
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
await page.goto('http://localhost:4932/', { waitUntil: 'networkidle0' });
await new Promise((r) => setTimeout(r, 8600));
await page.screenshot({ path: process.argv[2] });
console.log(await page.evaluate(() => [...document.querySelectorAll('.titel-bild')].map((b) => b.classList.contains('da'))));
await browser.close();
