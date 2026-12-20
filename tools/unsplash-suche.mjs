// Sucht freie Unsplash-Fotos ohne Schlüssel (Suchseite auslesen, Unsplash+ fällt raus) und baut einen Kontaktbogen.
// Aufruf: node tools/unsplash-suche.mjs <ausgabe.jpg> <ausrichtung> "begriff 1" "begriff 2" ...
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
import { writeFileSync } from 'node:fs';
const [AUS, RICHT, ...BEGRIFFE] = process.argv.slice(2);
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
const p = await browser.newPage();
await p.setViewport({ width: 1400, height: 1000 });
await p.setUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36');
const ids = [];
for (const b of BEGRIFFE) {
  await p.goto(`https://unsplash.com/s/photos/${encodeURIComponent(b.replace(/ /g, '-'))}?license=free&orientation=${RICHT}`, { waitUntil: 'networkidle2', timeout: 60000 }).catch(() => {});
  await p.evaluate(() => window.scrollBy(0, 2500)); await new Promise((r) => setTimeout(r, 1500));
  const neu = await p.evaluate(() => [...document.querySelectorAll('img[src*="images.unsplash.com/photo-"]')].map((i) => i.src.match(/photo-[\w-]+/)[0]));
  for (const n of neu) if (!ids.includes(n)) ids.push(n);
}
await browser.close();
const liste = ids.slice(0, 48);
writeFileSync(AUS.replace(/\.jpg$/, '.json'), JSON.stringify(liste));
const W = 300, H = RICHT === 'portrait' ? 400 : 200, cols = 8;
const kacheln = [];
for (const [i, id] of liste.entries()) {
  const r = await fetch(`https://images.unsplash.com/${id}?w=${W * 2}&q=70&fm=jpg`);
  if (!r.ok) continue;
  const bild = await sharp(Buffer.from(await r.arrayBuffer())).resize(W, H, { fit: 'cover' }).composite([{ input: Buffer.from(`<svg width="${W}" height="${H}"><rect width="34" height="20" fill="white"/><text x="4" y="15" font-size="14" font-family="Arial">${i}</text></svg>`), top: 0, left: 0 }]).jpeg().toBuffer();
  kacheln.push({ input: bild, left: (kacheln.length % cols) * W, top: Math.floor(kacheln.length / cols) * H });
}
await sharp({ create: { width: W * cols, height: H * Math.ceil(kacheln.length / cols), channels: 3, background: '#fff' } }).composite(kacheln).jpeg({ quality: 78 }).toFile(AUS);
console.log(liste.length, 'Fotos', AUS);
