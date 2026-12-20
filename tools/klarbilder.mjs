// Bilder der klaren Fassung (15.12.2026 abends, Vorbild toteme.com): nur echte Teile, keine fremden Fotos.
// Titel links: Nahaufnahme (Kjells Foto), Titel rechts: Freisteller auf hellem Grund mit weichem Bodenschatten.
// Aufruf: node tools/klarbilder.mjs
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';
const AUS = 'public/img/klar';
mkdirSync(AUS, { recursive: true });
const GRUND = { r: 236, g: 236, b: 234 };

async function nah(quelle, name, [w, h], breiten) {
  for (const [b, zusatz] of breiten) {
    await sharp(`public/img/k/${quelle}.webp`).resize(Math.round(b), Math.round((b * h) / w), { fit: 'cover', position: 'attention' }).webp({ quality: 80 }).toFile(`${AUS}/${name}${zusatz}.webp`);
  }
}
async function frei(quelle, name, W, H, anteil, tiefe = 0.56) {
  // durchsichtigen Rand abschneiden, sonst sitzt das Teil schief und der Schatten daneben
  const { data: zu, info: m } = await sharp(`public/img/k/${quelle}.webp`).trim({ threshold: 1 }).png().toBuffer({ resolveWithObject: true });
  let th = Math.round(H * anteil);
  let tw = Math.round((m.width * th) / m.height);
  if (tw > W * 0.8) { tw = Math.round(W * 0.8); th = Math.round((m.height * tw) / m.width); }
  const bild = await sharp(zu).resize(tw, th).toBuffer();
  const x = Math.round((W - tw) / 2);
  const y = Math.round(H * tiefe - th / 2);
  // weicher Bodenschatten: flache Ellipse, stark verwischt
  const sw = Math.round(tw * 0.78), sh = Math.round(H * 0.035);
  const schatten = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><ellipse cx="${W / 2}" cy="${y + th - sh * 0.2}" rx="${sw / 2}" ry="${sh}" fill="rgba(20,20,22,0.26)"/></svg>`)).blur(Math.max(8, H * 0.018)).png().toBuffer();
  await sharp({ create: { width: W, height: H, channels: 3, background: GRUND } })
    .composite([{ input: schatten }, { input: bild, left: x, top: y }])
    .webp({ quality: 82 })
    .toFile(`${AUS}/${name}.webp`);
}

// links: Kjells Originalfoto der Prada-Jacke am Ständer (scharf, 1472 × 1962); am Desktop 4:5, am Handy fast das ganze Bild
await sharp('public/img/k/pirelli-roh.webp').resize(1120, 1400, { fit: 'cover', position: 'centre' }).webp({ quality: 80 }).toFile(`${AUS}/titel-nah.webp`);
await sharp('public/img/k/pirelli-roh.webp').resize(720, 1200, { fit: 'cover', position: 'centre' }).webp({ quality: 78 }).toFile(`${AUS}/titel-nah-m.webp`);
await frei('goggle', 'titel-teil', 1440, 1800, 0.58, 0.48);
await frei('goggle', 'titel-teil-m', 780, 975, 0.6, 0.44);
// Nahaufnahmen für „Im Detail“ (je ein Teil, quadratisch)
for (const id of ['cp-strick', 'prada-weiss', 'stone-polo', 'keepall']) await nah(`${id}-d1`, `detail-${id}`, [1, 1], [[900, ''], [520, '-s']]);
// Die Tasche steht seit 19.12. im großen Feld; nur ihre Quelle (1280 px) trägt eine dritte, große Stufe
await nah('keepall-d1', 'detail-keepall', [1, 1], [[1280, '-g']]);
console.log('fertig', AUS);
