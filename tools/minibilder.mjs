// Kleine Vorschaubilder für den Lieferschein der Startseite (seit 19.12.2026): 52 px groß gezeigt, 120 px breit gespeichert.
// Aus jedem /img/k/<name>-s.webp entsteht /img/k/<name>-mini.webp. Fehlt ein Mini, nimmt die Seite das Kleinbild.
// Aufruf: node tools/minibilder.mjs
import sharp from 'sharp';
import { readdirSync, statSync } from 'node:fs';

const ORDNER = 'public/img/k';
let n = 0;
let summe = 0;
for (const datei of readdirSync(ORDNER)) {
  if (!datei.endsWith('-s.webp')) continue;
  const ziel = `${ORDNER}/${datei.replace(/-s\.webp$/, '-mini.webp')}`;
  await sharp(`${ORDNER}/${datei}`).resize({ width: 120, withoutEnlargement: true }).webp({ quality: 72, effort: 6, smartSubsample: true }).toFile(ziel);
  summe += statSync(ziel).size;
  n++;
}
console.log(`${n} Minis, zusammen ${(summe / 1024).toFixed(0)} kB`);
