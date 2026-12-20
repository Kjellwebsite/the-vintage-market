// Hintergrundbild für den Titel: Straßenszene ohne die Figur, entfärbt, aufgehellt, leicht unscharf.
// So bleibt die Seite weiß, und die farbige Ware steht scharf davor. Aufruf: node tools/titelbild.mjs
import sharp from 'sharp';

const QUELLE = 'public/img/hero-1.webp'; // 2400 × 1400, rechts die leere Straße
const stufen = [
  { ziel: 'public/img/titel.webp', schnitt: { left: 1390, top: 250, width: 1010, height: 568 }, breit: 1920, hoch: 1080, weich: 1.7, q: 60, a: 0.5, b: 122 },
  { ziel: 'public/img/titel-m.webp', schnitt: { left: 1500, top: 0, width: 900, height: 1400 }, breit: 900, hoch: 1400, weich: 1.8, q: 58, a: 0.62, b: 84 },
];
for (const s of stufen) {
  const aus = await sharp(QUELLE)
    .extract(s.schnitt)
    .resize(s.breit, s.hoch, { kernel: 'lanczos3' })
    .grayscale()
    .normalise()
    .blur(s.weich)
    .linear(s.a, s.b) // hoch gehängt: dunkelster Ton bleibt mittleres Grau; am Handy etwas kräftiger
    .webp({ quality: s.q, effort: 6 })
    .toFile(s.ziel);
  console.log(s.ziel, aus.width, 'x', aus.height, Math.round(aus.size / 1024), 'kB');
}
