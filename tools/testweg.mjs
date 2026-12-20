// Räumt nach einem abgebrochenen Prüflauf auf: Ladenuhr zurück, Testbestellungen weg, ihre Teile wieder frei, Prüfkunden weg.
// Dasselbe wie der Schritt „Aufräumen“ am Ende von ablauf.mjs, nur einzeln. Aufruf: node tools/testweg.mjs
import puppeteer from 'puppeteer-core';
import { readFileSync } from 'node:fs';

const env = Object.fromEntries(
  readFileSync('server/.env', 'utf8')
    .split('\n')
    .filter((z) => z.includes('='))
    .map((z) => [z.slice(0, z.indexOf('=')), z.slice(z.indexOf('=') + 1)]),
);
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
try {
  const s = await browser.newPage();
  await s.goto('http://localhost:4932/rechtliches/', { waitUntil: 'domcontentloaded' });
  const owner = (pfad, daten) =>
    s.evaluate(
      async (p, d) => {
        const r = await fetch('/api/owner/' + p, d === null ? {} : { method: 'POST', headers: { 'content-type': 'application/json', 'x-tvm': '1' }, body: JSON.stringify(d) });
        return { status: r.status, v: await r.json().catch(() => ({})) };
      },
      pfad,
      daten ?? null,
    );
  const an = await owner('anmelden', { passwort: env.OWNER_PASSWORT });
  if (an.status !== 200) throw new Error(`Anmelden: ${an.status}`);
  // Ladenuhr zurück auf echte Zeit (der Prüflauf verstellt sie; bricht er ab, bleibt sie sonst verstellt)
  const uhr = await owner('uhr', {});
  const weg = await owner('test-weg', {});
  const ende = await owner('alles');
  const frei = ende.v.teile.filter((t) => !t.demo && t.lage === 'frei').length;
  const nichtFrei = ende.v.teile.filter((t) => !t.demo && t.lage !== 'frei').map((t) => `${t.id}:${t.lage}`);
  console.log(`uhr ${uhr.status}, test-weg ${weg.status}, frei ${frei}, nicht frei: ${nichtFrei.join(', ') || '–'}, Prüfkunden: ${ende.v.kunden.filter((k) => k.mail.startsWith('pruefung-')).length}`);
} finally {
  await browser.close();
}
