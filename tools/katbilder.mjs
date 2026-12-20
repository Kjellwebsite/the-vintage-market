// Drei Beispielfotos für die Kategorien (Unsplash, freie Lizenz) laden und als WebP ablegen.
// Aufruf: node tools/katbilder.mjs
import sharp from 'sharp';
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';

const BILDER = {
  'k-jacken': '1769414761122-6ca0d27fa504',
  'k-westen': '1734835253104-ed37428e3e2c',
  'k-taschen': '1647540945262-7da3bd1a3d96',
};
mkdirSync('raw/suche/gross', { recursive: true });
for (const [name, id] of Object.entries(BILDER)) {
  const roh = `raw/suche/gross/${name}.jpg`;
  if (!existsSync(roh)) {
    const r = await fetch(`https://images.unsplash.com/photo-${id}?w=1200&h=1600&fit=crop&q=85&fm=jpg`);
    if (!r.ok) throw new Error(`${name}: ${r.status}`);
    writeFileSync(roh, Buffer.from(await r.arrayBuffer()));
  }
  const buf = readFileSync(roh);
  const a = await sharp(buf).resize(900, 1200).webp({ quality: 74, effort: 6 }).toFile(`public/img/${name}.webp`);
  const b = await sharp(buf).resize(480, 640).webp({ quality: 70, effort: 6 }).toFile(`public/img/${name}-s.webp`);
  console.log(name, Math.round(a.size / 1024), 'kB,', Math.round(b.size / 1024), 'kB');
}
