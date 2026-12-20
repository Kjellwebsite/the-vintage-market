// Fotos der edlen Fassung (15.12., Vorbild reviereclub.com): freie Unsplash-Fotos, alle in Schwarzweiß, damit sie ein Bild ergeben.
// Platzhalter, bis eigene Aufnahmen da sind. Quelle je Datei steht in public/img/edel/QUELLEN.txt (Unsplash License).
// Aufruf: node tools/edelbilder.mjs
import sharp from 'sharp';
import { existsSync, writeFileSync } from 'node:fs';
const FOTOS = {
  titel: 'photo-1795361311479-590a4e5807ab', // Frau im weißen Puffer vor Schwarz
  pruef: 'photo-1795361312276-a25ebcb7f4b0', // dieselbe Aufnahme, Atem in der Kälte
  lb1: 'photo-1795361311117-280b233b1a34', // dieselbe Aufnahme, Schal
  lb2: 'photo-1636209215839-282f3cdd4e07', // Mann in Lederjacke vor beleuchtetem Haus
  lb3: 'photo-1779598991854-4f8728ac59ab', // von hinten vor einer Glasfront (quer, wird hoch geschnitten)
  lb4: 'photo-1627126974732-20973ec8b4e5', // Hinterkopf, Lederjacke, Lichter
  lb5: 'photo-1594130619525-5f8032757117', // Mann am Telefon vor einem Palais bei Nacht
};
const quellen = [];
for (const [name, id] of Object.entries(FOTOS)) {
  const roh = `raw/edel/${name}.jpg`;
  if (!existsSync(roh)) {
    const r = await fetch(`https://images.unsplash.com/${id}?w=2600&q=90&fm=jpg`);
    if (!r.ok) throw new Error(`${name}: ${r.status}`);
    writeFileSync(roh, Buffer.from(await r.arrayBuffer()));
  }
  quellen.push(`${name}: https://unsplash.com/photos/${id.replace('photo-', '')} (Unsplash License)`);
  // Schwarzweiß mit etwas mehr Kontrast, Schwarz bleibt Schwarz
  const sw = () => sharp(roh).grayscale().linear(1.08, -6).modulate({ brightness: 0.97 });
  const quer = name === 'lb3';
  const lang = name === 'titel' ? [[1800, ''], [900, '-m']] : [[1000, ''], [560, '-s']];
  for (const [b, zusatz] of lang) {
    let bild = sw();
    if (quer) {
      const m = await sharp(roh).metadata();
      const w = Math.round((m.height * 3) / 4);
      bild = bild.extract({ left: Math.round(m.width * 0.6 - w / 2), top: 0, width: w, height: m.height });
    }
    await bild.resize({ width: b, withoutEnlargement: true }).webp({ quality: name === 'titel' ? 80 : 74 }).toFile(`public/img/edel/${name}${zusatz}.webp`);
  }
}
writeFileSync('public/img/edel/QUELLEN.txt', quellen.join('\n') + '\n');
console.log('fertig');
