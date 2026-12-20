// Vorschauen der Unsplash-Treffer laden und als nummerierten Bogen ablegen (Auswahl der Beispielfotos).
// Aufruf: node tools/fotowahl.mjs
import sharp from 'sharp';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';

const GRUPPEN = {
  jacke: ['1769414761122-6ca0d27fa504', '1535732176766-a9a9513547e5', '1535732278552-5a8a57552b63', '1590411914259-ab083f58d04b', '1535730142260-496e3db19f6f', '1548126032-079a0fb0099d', '1573156555591-189ac70df8fb', '1773236237623-ce96f0d0c574', '1790009719996-843f66f7a3b4', '1773236237912-a70c103ca16a', '1767257586789-3b5d09748311'],
  weste: ['1772319713406-6b0ec4772086', '1701269599853-ffe71f7fe5f4', '1648762803274-f92c36f5f569', '1734697188154-bfe7122c9233', '1734835253104-ed37428e3e2c', '1734174050967-fd2733dcb7bd', '1669901165514-e30072ec8dc9', '1680899011532-acfda501bad6'],
  tasche: ['1531938716357-224c16b5ace3', '1692506530242-c12d6c3ae2e2', '1541336318489-083c7d277b8e', '1647540945262-7da3bd1a3d96', '1556216756-9791daa53ad5', '1535120927584-0230f40fc1e2', '1732613839533-ac54fcee9d9c', '1650286712513-e1419fa096b2'],
};
mkdirSync('raw/suche', { recursive: true });
const teile = [];
let y = 0;
const B = 210;
const H = 280;
let breit = 0;
for (const [gruppe, ids] of Object.entries(GRUPPEN)) {
  let x = 0;
  for (let i = 0; i < ids.length; i++) {
    const datei = `raw/suche/${gruppe}-${i + 1}.jpg`;
    if (!existsSync(datei)) {
      const r = await fetch(`https://images.unsplash.com/photo-${ids[i]}?w=${B * 2}&h=${H * 2}&fit=crop&q=70&fm=jpg`);
      if (!r.ok) continue;
      writeFileSync(datei, Buffer.from(await r.arrayBuffer()));
    }
    const marke = Buffer.from(`<svg width="${B}" height="${H}"><rect x="0" y="0" width="74" height="24" fill="#000"/><text x="6" y="17" font-size="15" font-family="Arial" fill="#fff">${gruppe[0].toUpperCase()}${i + 1}</text></svg>`);
    teile.push({ input: await sharp(datei).resize(B, H).composite([{ input: marke }]).toBuffer(), left: x, top: y });
    x += B + 6;
    breit = Math.max(breit, x);
  }
  y += H + 6;
}
await sharp({ create: { width: breit, height: y, channels: 3, background: '#777777' } }).composite(teile).jpeg({ quality: 82 }).toFile('raw/sheets/fotowahl.jpg');
console.log('Bogen fertig', breit, y);
