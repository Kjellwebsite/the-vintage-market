// Lädt Vorbild-Bilder: Shopify-Admin-Abbildungen und Chrom-Embleme (Unsplash), setzt nummerierte Bögen.
// Aufruf: node tools/vorbild-holen.mjs
import sharp from 'sharp';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
const dir = 'bar/neu/roh';
mkdirSync(dir, { recursive: true });
async function hole(url, datei) {
  if (existsSync(datei)) return true;
  const r = await fetch(url);
  if (!r.ok) return false;
  writeFileSync(datei, Buffer.from(await r.arrayBuffer()));
  return true;
}
async function bogen(dateien, ziel, W, H, spalten) {
  const kacheln = [];
  for (const [i, f] of dateien.entries()) {
    try {
      const img = await sharp(f).resize(W, H, { fit: 'inside', background: '#111' }).extend({ top: 0, bottom: 0, left: 0, right: 0 }).toBuffer();
      const m = await sharp(img).metadata();
      const svg = Buffer.from(`<svg width="${m.width}" height="${m.height}"><rect width="40" height="24" fill="#000"/><text x="6" y="18" font-family="Helvetica" font-size="16" font-weight="700" fill="#fff">${i}</text></svg>`);
      kacheln.push({ input: await sharp(img).composite([{ input: svg }]).toBuffer(), left: (i % spalten) * (W + 8) + 8, top: Math.floor(i / spalten) * (H + 8) + 8 });
    } catch (e) {
      console.log('  übersprungen', f, String(e).slice(0, 60));
    }
  }
  const reihen = Math.ceil(dateien.length / spalten);
  await sharp({ create: { width: spalten * (W + 8) + 8, height: reihen * (H + 8) + 8, channels: 3, background: '#2a2a2e' } }).composite(kacheln).jpeg({ quality: 84 }).toFile(ziel);
  console.log(ziel);
}
// Shopify-Admin
const shop = [];
for (const name of ['shopify-orders', 'shopify-analytics']) {
  const urls = JSON.parse(readFileSync(`bar/neu/dash-${name}-bilder.json`, 'utf8'));
  for (const [i, u] of urls.entries()) {
    const f = `${dir}/${name}-${i}.${u.includes('.png') ? 'png' : 'jpg'}`;
    if (await hole(u, f)) shop.push(f);
  }
}
await bogen(shop, 'bar/neu-shopify-wahl.jpg', 640, 420, 4);
// Chrom-Embleme
const suche = JSON.parse(readFileSync('bar/neu/logo-suche.json', 'utf8'));
const ids = [...new Set([...suche['chrome-car-badge'], ...suche['chrome-emblem'], ...suche['hood-ornament'].slice(0, 8)])];
const chrom = [];
for (const [i, u] of ids.entries()) {
  const f = `${dir}/chrom-${i}.jpg`;
  if (await hole(`${u}?w=700&q=75&fm=jpg`, f)) chrom.push(f);
}
writeFileSync(`${dir}/chrom-ids.json`, JSON.stringify(ids, null, 1));
await bogen(chrom, 'bar/neu-chrom-wahl.jpg', 330, 240, 8);
