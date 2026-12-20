// Welche Teile haben Maße und mehrere Fotos? (für den Showcase-Film)
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--hide-scrollbars'] });
const s = await b.newPage();
await s.setViewport({ width: 1920, height: 1080 });
await s.goto('http://localhost:4932/', { waitUntil: 'networkidle0' });
const ids = await s.evaluate(() => [...new Set([...document.querySelectorAll('a[href^="/teil/"]')].map((a) => a.getAttribute('href')))]);
for (const id of ids) {
  await s.goto('http://localhost:4932' + id, { waitUntil: 'networkidle0' });
  const r = await s.evaluate(() => ({ fotos: document.querySelectorAll('.t-foto').length, ohneMasse: document.body.innerText.includes('noch keine Maße'), lage: document.querySelector('.t-daten')?.innerText.split('\n').slice(0, 3).join(' / ') }));
  console.log(id, r.fotos, r.ohneMasse ? 'ohne Maße' : 'mit Maßen', '|', r.lage);
}
await b.close();
