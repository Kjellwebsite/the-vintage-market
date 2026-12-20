// Webbilder der Ware hochskalieren (Kjell 10.12.2026: „skaliere die bilder hoch“). Lokal mit Real-ESRGAN x4plus
// (~/werkzeuge/realesrgan, offizielles Release von xinntao, Kjell hat Laden und Lauf erlaubt).
// Grundsatz: nichts erfinden. Real-ESRGAN verfälscht kleine Markenschrift („PIRELLI“ wurde zu Phantasiebuchstaben),
// deshalb bleibt an farbigen Stellen (Logos, Drucke, Badges, Monogramm) das klassisch vergrößerte Original; nur Stoff,
// Falten und Kanten bekommen die KI-Schärfe. Alpha kommt aus dem Original (keine erfundene Kontur).
// Die Bilder behalten ihr Seitenverhältnis: Messlinien in % und die Maße in der Datenbank bleiben gültig.
// Originale nach alt/img-k-vor-hoch/. Aufruf: node tools/hoch.mjs [name …]
import sharp from 'sharp';
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';

const BIN = `${homedir()}/werkzeuge/realesrgan/entpackt/realesrgan-ncnn-vulkan`;
const MOD = `${homedir()}/werkzeuge/realesrgan/entpackt/models`;
const K = 'public/img/k';
const ALT = 'alt/img-k-vor-hoch';
const W = 'work/hoch';
for (const d of [ALT, `${W}/ein`, `${W}/x4`]) mkdirSync(d, { recursive: true });

const wahl = process.argv.slice(2);
const namen = readdirSync(K)
  .filter((f) => f.endsWith('.webp') && !f.endsWith('-s.webp') && !f.startsWith('k-'))
  .map((f) => f.replace('.webp', ''))
  .filter((n) => !wahl.length || wahl.includes(n));

const glatt = (a, b, x) => Math.min(1, Math.max(0, (x - a) / (b - a)));

for (const n of namen) {
  if (!existsSync(`${ALT}/${n}.webp`)) copyFileSync(`${K}/${n}.webp`, `${ALT}/${n}.webp`);
  const quelle = `${ALT}/${n}.webp`;
  const m = await sharp(quelle).metadata();
  const detail = /-d\d$/.test(n);
  // Die Webbilder sind schon hochgerechnet (Nahaufnahmen 2×, Freisteller etwa 1,4×): zurück auf etwa Originaldichte
  const fe = detail ? 0.5 : 0.75;
  await sharp(quelle).resize(Math.round(m.width * fe)).png().toFile(`${W}/ein/${n}.png`);
  execFileSync(BIN, ['-i', `${W}/ein/${n}.png`, '-o', `${W}/x4/${n}.png`, '-n', 'realesrgan-x4plus', '-m', MOD], { stdio: 'ignore' });
  // Ziel: doppelt so groß, längste Seite höchstens 2000 (Nahaufnahmen 1280)
  const grenze = detail ? 1280 : 2000;
  const s = Math.min(2, grenze / Math.max(m.width, m.height));
  const bw = Math.round(m.width * s);
  const bh = Math.round(m.height * s);
  const roh = (p) => sharp(p).ensureAlpha().resize(bw, bh, { fit: 'fill', kernel: 'lanczos3' }).raw().toBuffer();
  const [esr, lan] = await Promise.all([roh(`${W}/x4/${n}.png`), roh(quelle)]);
  // Schutzmaske: Buntheit (max − min) des Originals, gespreizt und weich, damit auch weiße Schrift auf rotem Band geschützt ist
  const bunt = Buffer.alloc(bw * bh);
  for (let i = 0, p = 0; p < bw * bh; p++, i += 4) {
    const r = lan[i], g = lan[i + 1], b = lan[i + 2];
    bunt[p] = Math.round(255 * glatt(70, 120, Math.max(r, g, b) - Math.min(r, g, b)));
  }
  const weich = await sharp(bunt, { raw: { width: bw, height: bh, channels: 1 } }).blur(Math.max(2, bw / 300)).extractChannel(0).raw().toBuffer(); // sharp gibt sonst drei Kanäle zurück
  const aus = Buffer.alloc(bw * bh * 4);
  for (let i = 0, p = 0; p < bw * bh; p++, i += 4) {
    const schutz = Math.min(1, (weich[p] / 255) * 2.5);
    const k = 0.85 * (1 - schutz); // Anteil KI
    for (let c = 0; c < 3; c++) aus[i + c] = Math.round(esr[i + c] * k + lan[i + c] * (1 - k));
    aus[i + 3] = lan[i + 3];
  }
  const bild = sharp(aus, { raw: { width: bw, height: bh, channels: 4 } });
  const r = await (m.hasAlpha ? bild.webp({ quality: 88, alphaQuality: 95, effort: 6 }) : bild.removeAlpha().webp({ quality: 86, effort: 6 })).toFile(`${K}/${n}.webp`);
  let klein = '';
  if (existsSync(`${K}/${n}-s.webp`)) {
    if (!existsSync(`${ALT}/${n}-s.webp`)) copyFileSync(`${K}/${n}-s.webp`, `${ALT}/${n}-s.webp`);
    const ks = await sharp(`${ALT}/${n}-s.webp`).metadata();
    const f = Math.min(1.6, bw / ks.width);
    const kr = await sharp(`${K}/${n}.webp`).resize(Math.round(ks.width * f), Math.round(ks.height * f), { fit: 'fill' }).webp({ quality: 84, alphaQuality: 92 }).toFile(`${K}/${n}-s.webp`);
    klein = `, klein ${kr.width}×${kr.height}`;
  }
  console.log(`${n}: ${m.width}×${m.height} → ${r.width}×${r.height} (${Math.round(r.size / 1024)} kB${klein})`);
}
