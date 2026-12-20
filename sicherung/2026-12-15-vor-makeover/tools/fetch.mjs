// Lädt die Auswahl in voller Größe: node tools/fetch.mjs hero:0,26 port:6 ...
import fs from 'node:fs';
const ids = JSON.parse(fs.readFileSync('tools/ids.json','utf8'));
for (const arg of process.argv.slice(2)) {
  const [g, list] = arg.split(':');
  for (const i of list.split(',')) {
    const id = ids[g][+i], f = `raw/full/${g}-${i}.jpg`;
    if (fs.existsSync(f)) continue;
    const w = g==='hero' ? 2600 : 1600;
    const r = await fetch(`https://images.unsplash.com/photo-${id}?w=${w}&q=88&fm=jpg`);
    if (!r.ok) { console.log('FEHLT', f, r.status); continue; }
    fs.writeFileSync(f, Buffer.from(await r.arrayBuffer()));
  }
}
console.log(fs.readdirSync('raw/full').length, 'Dateien');
