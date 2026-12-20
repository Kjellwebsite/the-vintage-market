// Schaufenster bauen (seit 18.12.2026): der Laden als statische Vorschau ohne Backend, für Vercel mit der Domain des Kunden.
// Baut mit VITE_SCHAUFENSTER=1 nach .deploy/ (ohne Dashboard), friert den Stand des lokalen Backends ein
// und legt ihn als .deploy/schaufenster/laden.json ab. Tasche, Kasse, Konto und Drop-Alarm sagen im Schaufenster ab.
// Aufruf (Backend muss laufen, Dev-Server oder server/target/release/tvm-server auf 4933): node tools/schaufenster.mjs
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';

const BACKEND = 'http://127.0.0.1:4933';

const bau = spawnSync('npx', ['vite', 'build', '--outDir', '.deploy', '--emptyOutDir'], { stdio: 'inherit', env: { ...process.env, VITE_SCHAUFENSTER: '1' } });
if (bau.status !== 0) process.exit(bau.status ?? 1);
if (existsSync('.deploy/owner')) throw new Error('Das Dashboard ist mitgebaut worden, das darf ins Schaufenster nicht hinein.');

// Ohne Cookie fragen: so sieht ein fremder Besucher den Laden
const antwort = await fetch(`${BACKEND}/api/laden`);
if (!antwort.ok) throw new Error(`Backend antwortet nicht (${antwort.status}). Läuft es auf 4933?`);
const l = await antwort.json();

// Ist der laufende Drop leer (lokal startet jeden Freitag ein neuer, noch ohne Teile), zeigt das Schaufenster
// den letzten Drop mit Ware als laufend und den leeren als nächsten. Sonst stünde im Titel „Noch 0 Teile“.
if (l.drop && !l.teile.some((t) => t.drop === l.drop.nr)) {
  const leer = l.drop;
  const nr = Math.max(...l.teile.map((t) => t.drop ?? 0));
  const seine = l.teile.filter((t) => t.drop === nr);
  if (seine.length) {
    l.drop = { ...leer, nr, start: seine[0].dropStart, gesamt: seine.length, rest: seine.filter((t) => t.lage !== 'verkauft').length, notiz: '', titel: '' };
    l.naechster = { nr: leer.nr, start: leer.start, notiz: leer.notiz, offenFuerMich: false, teile: 0, goldAb: leer.start - 24 * 3600, goldOffen: false };
    l.jetzt = leer.start - 3600;
    console.log(`Drop ${leer.nr} ist noch leer: gezeigt wird Drop ${nr} als laufend, ${leer.nr} als nächster.`);
  }
}

l.entwurf = false;
l.ich = { ...l.ich, angemeldet: false, mail: null, name: '', kaeufe: 0, stufe: 0, rabatt: 0, reservierung: null, reservierungen: [], reservVerbraucht: [], entwurf: false };
l.mailAn = false;
l.offen = null;
l.tasche = [];
l.zahlung = 'test';
// Was gerade in fremden Taschen oder reserviert liegt, ist für den Besucher frei; Verkauftes bleibt verkauft
for (const t of l.teile) {
  if (t.lage !== 'verkauft') t.lage = 'frei';
  t.bis = null;
  t.meinHalt = null;
  t.meinPreis = t.preis;
}

mkdirSync('.deploy/schaufenster', { recursive: true });
writeFileSync('.deploy/schaufenster/laden.json', JSON.stringify(l));
writeFileSync('.deploy/.vercelignore', '.env*\n.vercel\n');

const frei = l.teile.filter((t) => t.lage === 'frei').length;
console.log(`\nSchaufenster fertig: ${l.teile.length} Teile (${frei} frei), Drop ${l.drop?.nr ?? '-'} läuft, nächster Drop ${l.naechster?.nr ?? '-'}.`);
console.log('Weiter: cd .deploy && vercel link --yes --project the-vintage-market-entwurf --scope sidus && vercel deploy --prod --yes --scope sidus');
