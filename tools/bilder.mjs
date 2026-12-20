// Baut alle Web-Bilder nach public/img. Aufruf: node tools/bilder.mjs
import sharp from 'sharp'; import fs from 'node:fs';
const out = 'public/img'; fs.mkdirSync(out, { recursive: true });
// ein gemeinsamer Look: etwas weniger Farbe, kein zusätzlicher Kontrast (Titelbilder bleiben hell)
const grade = (s, stark = true) => (stark ? s.modulate({ saturation: 0.84 }).linear(1.05, -6) : s.modulate({ saturation: 0.62, brightness: 1.03 }).linear(1.04, -4));
const jobs = [];
const cover = (src, name, w, h, pos = 'attention', q = 78, stark = true) =>
  jobs.push(grade(sharp(`raw/full/${src}.jpg`).resize(w, h, { fit: 'cover', position: pos }), stark).webp({ quality: q }).toFile(`${out}/${name}.webp`));
// Hochkant-Ausschnitt mit festem Mittelpunkt (fx = Anteil der Bildbreite)
const hoch = async (src, name, fx) => {
  const f = `raw/full/${src}.jpg`; const m = await sharp(f).metadata();
  const cw = Math.round((m.height * 900) / 1500);
  const left = Math.max(0, Math.min(m.width - cw, Math.round(fx * m.width - cw / 2)));
  return grade(sharp(f).extract({ left, top: 0, width: cw, height: m.height }).resize(900, 1500), false).webp({ quality: 76 }).toFile(`${out}/${name}.webp`);
};

// Titelbilder: Tageslicht zuerst
[['hero-2', 'hero-1', 0.535], ['hero-13', 'hero-2', 0.43]].forEach(([s, n, fx]) => {
  // erstes Titelbild: linken Rand (weißer Roller) wegschneiden, damit die Schrift auf dunklem Grund steht
  if (s === 'hero-2') jobs.push(sharp(`raw/full/${s}.jpg`).metadata().then((m) => grade(sharp(`raw/full/${s}.jpg`).extract({ left: Math.round(m.width * 0.13), top: 0, width: Math.round(m.width * 0.87), height: m.height }).resize(2400, 1400, { fit: 'cover', position: 'centre' }), false).webp({ quality: 78 }).toFile(`${out}/${n}.webp`)));
  else cover(s, n, 2400, 1400, 'centre', 78, false);
  jobs.push(hoch(s, n + '-m', fx));
});
[['port-6', 'cat-jeans'], ['port-11', 'cat-jacken'], ['port-21', 'cat-strick'], ['port-43', 'cat-tracksuits']].forEach(([s, n]) =>
  jobs.push(sharp(`raw/full/${s}.jpg`).resize(1000, 1400, { fit: 'cover', position: 'attention' }).modulate({ saturation: 0.42 }).linear(1.06, -6).webp({ quality: 78 }).toFile(`${out}/${n}.webp`)));
['port-17', 'port-16', 'port-13', 'port-33', 'port-44', 'port-18', 'port-9', 'port-46'].forEach((s, i) =>
  jobs.push(sharp(`raw/full/${s}.jpg`).resize(720, 900, { fit: 'cover', position: 'attention' }).modulate({ saturation: 0.42 }).linear(1.06, -6).webp({ quality: 76 }).toFile(`${out}/feed-${i + 1}.webp`)));
// Kundenfotos: Handybilder, nicht nachbearbeitet
['kunden-3', 'kunden-63', 'cust-10', 'kunden-55', 'kunden-95', 'kunden-59'].forEach((s, i) =>
  jobs.push(sharp(`raw/full/${s}.jpg`).resize(600, 700, { fit: 'cover', position: i === 2 ? 'centre' : 'attention' }).webp({ quality: 74 }).toFile(`${out}/kunde-${i + 1}.webp`)));
jobs.push(sharp('raw/full/port-10.jpg').resize(1400, 1500, { fit: 'cover', position: 'attention' }).modulate({ saturation: 0.42 }).linear(1.06, -6).webp({ quality: 78 }).toFile(`${out}/alarm.webp`));
for (const f of fs.readdirSync('work/cut').filter((f) => f.endsWith('.png')))
  jobs.push(sharp(`work/cut/${f}`).resize(900, 900, { fit: 'inside' }).webp({ quality: 86, alphaQuality: 90 }).toFile(`${out}/p-${f.replace('.png', '')}.webp`));

// Nahaufnahmen der Prüfpunkte aus dem Originalfoto des Bombers
{
  const f = 'raw/prod/bomber.jpg'; const m = await sharp(f).metadata();
  const reg = { left: Math.round(0.05 * m.width), top: Math.round(0.2 * m.height), width: Math.round(0.88 * m.width), height: Math.round(0.77 * m.height) };
  const kw = 440, kh = Math.round((kw * reg.height) / reg.width);
  const { data } = await sharp(f).extract(reg).resize(kw, kh).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const bg = [data[0], data[1], data[2]];
  let x0 = kw, x1 = 0, y0 = kh, y1 = 0;
  for (let y = 0; y < kh; y++) for (let x = 0; x < kw; x++) {
    const i = (y * kw + x) * 3;
    if (Math.abs(data[i] - bg[0]) + Math.abs(data[i + 1] - bg[1]) + Math.abs(data[i + 2] - bg[2]) > 90) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  }
  const k = reg.width / kw;
  // oben rechts ragt der Arm ins Bild: Kasten auf die Maße des Freistellers (2291 x 2743) ziehen, unten links bündig
  const box = { x: reg.left + x0 * k, y: reg.top + y1 * k - 2743, w: 2291, h: 2743 };
  const punkte = [['etikett', 50, 9], ['aermel', 86, 43], ['zipper', 50, 60], ['bund', 89, 88]];
  const g = Math.round(box.w * 0.17);
  for (const [name, px, py] of punkte) {
    const left = Math.round(Math.max(0, Math.min(m.width - g, box.x + (box.w * px) / 100 - g / 2)));
    const top = Math.round(Math.max(0, Math.min(m.height - g, box.y + (box.h * py) / 100 - g / 2)));
    jobs.push(sharp(f).extract({ left, top, width: g, height: g }).resize(280, 280).webp({ quality: 82 }).toFile(`${out}/nah-${name}.webp`));
  }
  console.log('Bomber-Kasten', JSON.stringify(box), 'Ausschnitt', g);
}

await Promise.all(jobs);
// Kleine Fassungen fürs Handy (srcset): gleiche Bilder, kürzere Kante
{
  const klein = [];
  for (const f of fs.readdirSync(out)) {
    if (/-s\.webp$|-m\.webp$|^nah-|^hero-/.test(f)) continue;
    const breite = f.startsWith('p-') ? 480 : f.startsWith('cat-') ? 600 : f.startsWith('feed-') ? 320 : f.startsWith('kunde-') ? 440 : f === 'alarm.webp' ? 780 : 0;
    if (!breite) continue;
    const alpha = f.startsWith('p-');
    klein.push(sharp(`${out}/${f}`).resize(breite, alpha ? breite : null, alpha ? { fit: 'inside' } : {}).webp(alpha ? { quality: 82, alphaQuality: 88 } : { quality: 72 }).toFile(`${out}/${f.replace('.webp', '-s.webp')}`));
  }
  // Titelbild fürs Handy: 780 px reichen für 390 px bei doppelter Dichte
  for (const n of ['hero-1-m', 'hero-2-m']) klein.push(sharp(`${out}/${n}.webp`).resize(780).webp({ quality: 70 }).toFile(`${out}/${n}s.webp`));
  await Promise.all(klein);
}
const list = fs.readdirSync(out);
console.log(list.length, 'Bilder,', Math.round(list.reduce((a, f) => a + fs.statSync(`${out}/${f}`).size, 0) / 1024), 'kB');
