// Kontaktbogen: lädt Vorschauen und setzt sie nummeriert zusammen.
import fs from 'node:fs'; import sharp from 'sharp';
const ids = JSON.parse(fs.readFileSync('tools/ids.json','utf8'));
const only = process.argv[2];
for (const [g, list] of Object.entries(ids)) {
  if (only && g !== only) continue;
  const W = g==='hero'?300:((g==='prod2'||g==='kunden')?150:200), H = g==='hero'?200:((g==='prod2'||g==='kunden')?190:266), cols = g==='hero'?6:((g==='prod2'||g==='kunden')?12:9);
  const tiles = await Promise.all(list.map(async (id,i)=>{
    const f = `raw/thumb/${id}.jpg`;
    if (!fs.existsSync(f)) { const r = await fetch(`https://images.unsplash.com/photo-${id}?w=400&q=60&fm=jpg`); if(!r.ok) return null; fs.writeFileSync(f, Buffer.from(await r.arrayBuffer())); }
    const img = await sharp(f).resize(W,H,{fit:'cover'}).toBuffer();
    const label = Buffer.from(`<svg width="${W}" height="${H}"><rect width="40" height="22" fill="#000"/><text x="5" y="16" font-family="Helvetica" font-size="15" font-weight="700" fill="#fff">${i}</text></svg>`);
    return { input: await sharp(img).composite([{input:label}]).toBuffer(), left:(i%cols)*W, top:Math.floor(i/cols)*H };
  }));
  const rows = Math.ceil(list.length/cols);
  await sharp({create:{width:cols*W,height:rows*H,channels:3,background:'#222'}}).composite(tiles.filter(Boolean)).jpeg({quality:80}).toFile(`raw/sheets/${g}.jpg`);
  console.log(g, list.length, 'ok', tiles.filter(t=>!t).length, 'fehl');
}
