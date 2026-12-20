// Kontaktbogen aus einem Ordner: node tools/bogen.mjs <ordner> <ziel.jpg> <spalten> <kachelbreite>
import sharp from 'sharp'; import fs from 'node:fs';
const [dir, ziel, sp = '4', kb = '480'] = process.argv.slice(2);
const n = fs.readdirSync(dir).filter((f) => f.endsWith('.png')).sort();
const m = await sharp(`${dir}/${n[0]}`).metadata();
const W = +kb, H = Math.round((W * m.height) / m.width), C = +sp;
const t = await Promise.all(n.map(async (f, i) => ({ input: await sharp(`${dir}/${f}`).resize(W, H).toBuffer(), left: (i % C) * (W + 8), top: Math.floor(i / C) * (H + 8) })));
await sharp({ create: { width: C * (W + 8), height: Math.ceil(n.length / C) * (H + 8), channels: 3, background: '#ff00ff' } }).composite(t).jpeg({ quality: 82 }).toFile(ziel);
console.log(ziel, n.length);
