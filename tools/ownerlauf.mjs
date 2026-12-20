// Geht das Owner-Dashboard kopflos durch: Anmeldung, jede Ansicht, Sperren und Reservierung im Blick, Bestellung versenden,
// zustellen, Rückgabe erstatten, Drop anlegen, Teil mit Fotos und Maßen anlegen, Kunde öffnen, Regeln ändern.
// Räumt danach alles wieder weg. Aufruf: node tools/ownerlauf.mjs [basis]
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const BASIS = process.argv[2] || 'http://localhost:4932';
const ORDNER = 'loop/aufnahmen/owner';
mkdirSync(ORDNER, { recursive: true });
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
const fehler = [];
const befunde = [];
const pruefe = (ok, text) => {
  befunde.push(`${ok ? 'ok ' : 'FEHLT'} ${text}`);
  if (!ok) fehler.push(text);
};
const env = Object.fromEntries(
  readFileSync('server/.env', 'utf8')
    .split('\n')
    .filter((z) => z.includes('='))
    .map((z) => [z.slice(0, z.indexOf('=')), z.slice(z.indexOf('=') + 1)]),
);

const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--hide-scrollbars'] });
const erwartet = { n: 0 };
async function seite(b, h, dpr, handy, kontext = browser) {
  const s = await kontext.newPage();
  s.on('console', (m) => {
    if (m.type() !== 'error') return;
    if (erwartet.n > 0 && /status of 4\d\d/.test(m.text())) return void erwartet.n--;
    fehler.push(`Konsole: ${m.text()}`);
  });
  s.on('pageerror', (e) => fehler.push(`Seitenfehler: ${e}`));
  await s.setViewport({ width: b, height: h, deviceScaleFactor: dpr, isMobile: handy, hasTouch: handy });
  return s;
}
const bilder = [];
async function bild(s, name, ganz = true) {
  await s.mouse.move(2, 2); // kein Zeiger über einem Diagramm
  if (ganz) await s.evaluate(() => scrollTo(0, 0));
  await warte(500);
  const ueber = await s.evaluate(() => document.documentElement.scrollWidth - Math.round(visualViewport?.width ?? innerWidth));
  pruefe(ueber <= 0, `${name}: kein seitlicher Überstand (${ueber})`);
  const datei = `${ORDNER}/${name}.png`;
  await s.screenshot({ path: datei, fullPage: ganz });
  bilder.push(datei);
}
const klick = (s, sel) => s.evaluate((q) => document.querySelector(q).click(), sel);
const text = (s, sel) => s.evaluate((q) => document.querySelector(q)?.textContent ?? '', sel);
const gehe = async (s, hash) => {
  await s.evaluate((h) => (location.hash = h), hash);
  await warte(350);
};
// Ein Besucher des Ladens in eigenem Kontext; `rufe` schickt eine Anfrage als dieser Besucher
async function besucher() {
  const s = await (await browser.createBrowserContext()).newPage();
  await s.goto(`${BASIS}/rechtliches/`, { waitUntil: 'domcontentloaded' });
  await s.evaluate(() => fetch('/api/laden'));
  const rufe = (pfad, daten) =>
    s.evaluate(
      async (p, d) => {
        const r = await fetch('/api/' + p, { method: 'POST', headers: { 'content-type': 'application/json', 'x-tvm': '1' }, body: JSON.stringify(d) });
        return { status: r.status, v: await r.json().catch(() => ({})) };
      },
      pfad,
      daten,
    );
  return { s, rufe };
}
const owner = (s, pfad, daten) =>
  s.evaluate(
    async (p, d) => {
      const r = await fetch('/api/owner/' + p, d === null ? {} : { method: 'POST', headers: { 'content-type': 'application/json', 'x-tvm': '1' }, body: JSON.stringify(d) });
      return { status: r.status, v: await r.json().catch(() => ({})) };
    },
    pfad,
    daten ?? null,
  );

const d = await seite(1440, 900, 1, false);
erwartet.n = 2; // die Abfrage ohne Anmeldung und das falsche Passwort
await d.goto(`${BASIS}/owner/`, { waitUntil: 'networkidle2' });
await d.waitForSelector('#anmelden');
await d.type('input[name="passwort"]', 'falsch');
await klick(d, '#anmelden button');
await d.waitForFunction(() => document.querySelector('.fehlertext')?.textContent.includes('stimmt nicht'));
pruefe(true, 'Falsches Passwort wird abgewiesen');
await d.evaluate(() => (document.querySelector('input[name="passwort"]').value = ''));
await d.evaluate(() => (document.querySelector('.fehlertext').textContent = ''));
await bild(d, 'd-00-anmeldung', false);
await d.type('input[name="passwort"]', env.OWNER_PASSWORT);
await klick(d, '#anmelden button');
await d.waitForSelector('.kennzahlen');

/* ---------- Der Laden lebt: eine bezahlte Bestellung, eine Tasche, eine offene Kasse, eine Reservierung ---------- */
const mail = `pruefung-owner-${Date.now()}@tvm.test`;
const bea = await besucher();
await bea.rufe('tasche', { id: 'kapuze' });
const bestellt = await bea.rufe('kasse', { mail, name: 'Bea Beispiel', strasse: 'Prüfweg 2', plz: '21244', ort: 'Buchholz', land: 'DE' });
const nr = bestellt.v.nr;
await bea.rufe('kasse/test', { nr, k: bestellt.v.k });
const code = await bea.rufe('konto/code', { mail });
await bea.rufe('konto/anmelden', { mail, code: code.v.entwurfCode });
const kundenId = (await owner(d, 'alles')).v.kunden.find((k) => k.mail === mail)?.id;
await owner(d, 'kunde', { id: kundenId, gutschrift: 4 }); // mit dem Kauf zusammen fünf: Gold
const res = await bea.rufe('reservieren', { id: 'keepall' });
pruefe(res.status === 200, 'Prüfkundin ist Gold und reserviert ein Teil');
const anna = await besucher();
await anna.rufe('tasche', { id: 'softshell' });
const carl = await besucher();
await carl.rufe('tasche', { id: 'goggle' });
const offen = await carl.rufe('kasse', { mail: `pruefung-carl-${Date.now()}@tvm.test`, name: 'Carl Beispiel', strasse: 'Prüfweg 3', plz: '21244', ort: 'Buchholz', land: 'DE' });

await d.reload({ waitUntil: 'networkidle2' });
await d.waitForSelector('.kennzahlen');
pruefe((await d.$$('.kennzahlen .kz')).length === 5, 'Übersicht zeigt fünf Kennzahlen');
pruefe((await d.$$('.kennzahlen .delta')).length >= 4, 'Kennzahlen tragen den Vergleich zum Zeitraum davor');
pruefe((await d.$$('#d-umsatz .saeule')).length === 14, 'Umsatz-Diagramm hat 14 Tage');
pruefe((await text(d, '.aufgaben')).includes('1 Bestellung zu versenden'), 'Übersicht meldet die Bestellung als zu versenden');
const lage = await text(d, '.lagezeile');
pruefe(/In Taschen1/.test(lage) && /An der Kasse1/.test(lage) && /Reserviert1/.test(lage), `Jetzt im Laden zählt Tasche, Kasse und Reservierung (${lage})`);
pruefe((await text(d, '.lagezeile + .liste')).includes('Bea Beispiel'), 'Jetzt im Laden nennt, für wen reserviert ist');
// Warenumsatz der Kennzahl = Summe der Drops im selben Zeitraum? Bei „Alles“ muss es aufgehen.
await klick(d, '[data-akt="zeitraum"][data-f="0"]');
await warte(300);
const gleich = await d.evaluate(() => {
  const zahl = (t) => Number(t.replace(/[^\d,]/g, '').replace(',', '.'));
  const kz = zahl(document.querySelector('.kennzahlen .kz b').textContent);
  const drops = [...document.querySelectorAll('.tafel')].find((t) => t.querySelector('h2')?.textContent === 'Drops');
  const summe = [...drops.querySelectorAll('tbody tr td:last-child')].reduce((a, z) => a + zahl(z.textContent), 0);
  return { kz, summe: Math.round(summe * 100) / 100 };
});
pruefe(Math.abs(gleich.kz - gleich.summe) < 0.01, `Warenumsatz gesamt stimmt mit der Summe der Drops überein (${gleich.kz} / ${gleich.summe})`);
await klick(d, '[data-akt="zeitraum"][data-f="14"]');
await warte(300);
await bild(d, 'd-01-uebersicht');

await gehe(d, '#bestellungen');
await d.waitForSelector(`tr[data-nr="${nr}"]`);
await klick(d, `tr[data-nr="${nr}"]`);
await d.waitForSelector('.detail-raster');
await bild(d, 'd-02-bestellung-zu-versenden');
await d.type(`#sendung-${nr}`, '00340434161094042557');
await klick(d, `[data-akt="versendet"][data-nr="${nr}"]`);
await d.waitForFunction(() => document.querySelector('#meldung')?.textContent.includes('versendet'));
await klick(d, '[data-akt="best-filter"][data-f="unterwegs"]');
pruefe((await d.$(`tr[data-nr="${nr}"]`)) !== null, 'Versendete Bestellung steht unter „Unterwegs“');
await klick(d, `tr[data-nr="${nr}"]`);
await klick(d, `[data-akt="zugestellt"][data-nr="${nr}"]`);
await d.waitForFunction(() => document.querySelector('#meldung')?.textContent.includes('zugestellt'));
await klick(d, '[data-akt="best-filter"][data-f="zugestellt"]');
pruefe((await d.$(`tr[data-nr="${nr}"]`)) !== null, 'Zugestellte Bestellung steht unter „Zugestellt“');
// Die Kundin meldet die Rückgabe an; der Owner sieht sie und erstattet in zwei Schritten
const zurueck = await bea.rufe('konto/rueckgabe', { nr, grund: 'Sitzt an den Schultern zu eng' });
pruefe(zurueck.status === 200, 'Kundin meldet die Rückgabe an');
await d.reload({ waitUntil: 'networkidle2' });
await gehe(d, '#bestellungen');
await klick(d, '[data-akt="best-filter"][data-f="rueckgabe"]');
await d.waitForSelector(`tr[data-nr="${nr}"]`);
await klick(d, `tr[data-nr="${nr}"]`);
await d.waitForSelector('.detail-raster');
pruefe((await text(d, '.detail-raster')).includes('Schultern'), 'Der Grund der Rückgabe steht an der Bestellung');
await klick(d, `[data-akt="erstattet"][data-nr="${nr}"]`);
pruefe((await text(d, `[data-akt="erstattet"][data-nr="${nr}"]`)).includes('Noch einmal'), 'Erstatten fragt nach: erst der zweite Klick gilt');
await bild(d, 'd-03-bestellung-rueckgabe');
await klick(d, '[data-akt="best-filter"][data-f="alle"]');
await warte(300);
await bild(d, 'd-04-bestellungen-alle', false);

await gehe(d, '#drops');
await d.waitForSelector('.liste');
await klick(d, '[data-akt="drop-auf"][data-id="neu"]');
await d.waitForSelector('form[data-form="drop"]');
const neueNr = await d.evaluate(() => Number(document.querySelector('form[data-form="drop"] input[name="nr"]').value));
await d.type('form[data-form="drop"] input[name="notiz"]', 'Prüfung');
await bild(d, 'd-05-drops');
await klick(d, 'form[data-form="drop"] button[type="submit"]');
await d.waitForFunction((n) => [...document.querySelectorAll('.liste td b')].some((b) => b.textContent === `Drop ${n}`), {}, neueNr);
pruefe(true, `Drop ${neueNr} angelegt`);
pruefe(/Kommt (heute|morgen|in \d+ Tagen)/.test(await text(d, '.liste')), 'Kommende Drops nennen die Kalendertage bis zum Start');

await gehe(d, '#teile');
await d.waitForSelector('.werkzeile');
await d.select('select[data-filter="drop"]', '14');
await warte(300);
pruefe((await text(d, '.liste')).includes('für Bea Beispiel'), 'Teile-Liste nennt, für wen reserviert ist');
await bild(d, 'd-06-teile');
await d.select('select[data-filter="drop"]', '0');
await gehe(d, '#teile/neu');
await d.waitForSelector('#editor');
erwartet.n = 1; // Speichern ohne Marke
await klick(d, '#speichern');
await d.waitForSelector('.feld.falsch');
pruefe((await text(d, '.feld.falsch .fehlertext')).includes('Marke'), 'Fehlende Marke wird am Feld gemeldet');
await d.type('input[name="marke"]', 'Stone Island');
await d.type('input[name="name"]', 'Prüfjacke Schwarz');
await d.type('input[name="preis"]', '279,50');
await d.type('input[name="einkauf"]', '120');
await d.type('input[name="massCm"]', '59');
await d.type('input[name="mw0"]', 'Ärmel');
await d.type('input[name="mc0"]', '66');
await d.select('select[name="drop"]', String(neueNr));
pruefe((await d.evaluate(() => document.querySelector('#marge').value)).includes('57 %'), 'Editor rechnet die Marge aus');
const datei = await d.$('#datei');
await datei.uploadFile(resolve('public/img/k/stone-paar.webp'));
await d.waitForFunction(() => document.querySelector('#vorschau')?.src.includes('/bilder/'), { timeout: 15000 });
const dateien = await d.$('#dateien');
await dateien.uploadFile(resolve('public/img/k/stone-grau-d1.webp'), resolve('public/img/k/stone-grau-d2.webp'));
await d.waitForFunction(() => document.querySelectorAll('#fotoliste img').length === 2, { timeout: 15000 });
await d.type('[data-fototext="0"]', 'Kompass-Badge am Ärmel');
// Messlinie ziehen
await klick(d, '#linienknopf');
const r = await d.evaluate(() => {
  document.querySelector('#rahmen').scrollIntoView({ block: 'center' });
  const c = document.querySelector('#rahmen').getBoundingClientRect();
  return { x: c.left, y: c.top, w: c.width, h: c.height };
});
await d.mouse.move(r.x + r.w * 0.2, r.y + r.h * 0.45);
await d.mouse.down();
await d.mouse.move(r.x + r.w * 0.5, r.y + r.h * 0.46, { steps: 6 });
await d.mouse.up();
pruefe(await d.evaluate(() => !document.querySelector('#e-linie').hidden), 'Messlinie ist gesetzt');
await bild(d, 'd-07-teil-bearbeiten');
await klick(d, '#speichern');
await d.waitForSelector('.werkzeile');
pruefe((await text(d, '.liste')).includes('Prüfjacke Schwarz'), 'Neues Teil steht in der Liste');
const gespeichert = (await owner(d, 'alles')).v.teile.find((t) => t.name === 'Prüfjacke Schwarz');
pruefe(gespeichert?.fotos.length === 2 && gespeichert?.masse[0]?.cm === 66 && gespeichert?.einkauf === 12000, 'Weitere Fotos, weiteres Maß und Einkauf sind gespeichert');
// Im Laden ist das Teil erst zu sehen, wenn sein Drop offen ist
const imLaden = await d.evaluate(() => fetch('/api/laden').then((x) => x.json()).then((l) => l.teile.some((t) => t.name === 'Prüfjacke Schwarz')));
pruefe(!imLaden, 'Teil eines künftigen Drops ist im Laden noch nicht zu sehen');
await gehe(d, '#uebersicht');
await d.waitForSelector('.kennzahlen');
const gefragt = await d.evaluate(() => [...document.querySelectorAll('.tafel')].find((t) => t.querySelector('h2')?.textContent === 'Gefragt und noch da')?.textContent ?? '');
pruefe(!gefragt.includes('Prüfjacke'), 'Teil eines künftigen Drops steht nicht unter „Gefragt und noch da“');

await gehe(d, '#kunden');
await d.waitForSelector('.liste');
await d.type('[data-filter="kunde"]', 'Bea');
await warte(300);
await klick(d, `tr[data-akt="kunde-auf"][data-id="${kundenId}"]`);
await d.waitForSelector('.detail-raster');
pruefe((await text(d, '.detail-raster')).includes(nr) && (await text(d, '.detail-raster')).includes('Keepall'), 'Kunde lässt sich öffnen: Bestellung und Reservierung stehen da');
await bild(d, 'd-08-kunde-offen', false);
await d.evaluate(() => {
  const f = document.querySelector('[data-filter="kunde"]');
  f.value = '';
  f.dispatchEvent(new Event('input', { bubbles: true }));
});
await warte(300);
await bild(d, 'd-09-kunden', false);
await gehe(d, '#post');
await d.waitForSelector('.post');
pruefe((await text(d, '.post')).includes('ist unterwegs'), 'Versandmeldung liegt im Postausgang');
pruefe((await text(d, '.post')).includes('Rückgabe'), 'Meldung zur Rückgabe liegt im Postausgang');
await klick(d, '[data-akt="post-auf"][data-i="0"]');
await bild(d, 'd-10-alarm-und-post', false);
await gehe(d, '#einstellungen');
await d.waitForSelector('form[data-form="regeln"]');
await bild(d, 'd-11-einstellungen');
// Regel ändern und zurückstellen
const setzeRabatt = async (n) => {
  await d.evaluate((w) => (document.querySelector('input[name="rabatt"]').value = w), String(n));
  await klick(d, '.kopfleiste button[type="submit"]');
  await d.waitForFunction(() => document.querySelector('#meldung')?.classList.contains('da'));
  await warte(400);
  return d.evaluate(() => fetch('/api/laden').then((x) => x.json()).then((l) => l.regeln.rabatt));
};
pruefe((await setzeRabatt(15)) === 15, 'Geänderter Nachlass gilt sofort im Laden');
pruefe((await setzeRabatt(10)) === 10, 'Nachlass wieder auf 10 %');
// Nur eine Schrift im ganzen Dashboard
await gehe(d, '#post');
const schriften = await d.evaluate(() => [...new Set([...document.querySelectorAll('body *')].map((e) => getComputedStyle(e).fontFamily.split(',')[0].replace(/["']/g, '').trim()))]);
pruefe(schriften.length === 1 && schriften[0] === 'Archivo', `Eine Schrift im Dashboard (${schriften.join(', ')})`);

/* ---------- Handy ---------- */
const m = await seite(390, 800, 2, true);
await m.goto(`${BASIS}/owner/`, { waitUntil: 'networkidle2' });
await m.waitForSelector('.kennzahlen');
await bild(m, 'm-01-uebersicht');
await gehe(m, '#bestellungen');
await klick(m, '[data-akt="best-filter"][data-f="alle"]');
await warte(300);
const standSichtbar = await m.evaluate(() => {
  const z = document.querySelector('.liste tbody tr .zustand')?.getBoundingClientRect();
  return !!z && z.right <= innerWidth && z.width > 0;
});
pruefe(standSichtbar, 'Handy: Summe und Stand der Bestellung stehen im Bild');
await bild(m, 'm-02-bestellungen', false);
await gehe(m, '#teile/neu');
await m.waitForSelector('#editor');
await bild(m, 'm-03-teil-bearbeiten');

/* ---------- Aufräumen ---------- */
const aus = [];
aus.push((await owner(d, 'bestellung', { nr, aktion: 'erstattet', zurueck: true })).status);
aus.push((await bea.rufe('reservieren', { id: null })).status);
aus.push((await anna.rufe('tasche/weg', { id: 'softshell' })).status);
aus.push((await carl.rufe('kasse/abbrechen', { nr: offen.v.nr })).status);
aus.push((await carl.rufe('tasche/weg', { id: 'goggle' })).status);
aus.push((await owner(d, 'test-weg', {})).status);
let alles = (await owner(d, 'alles')).v;
for (const t of alles.teile.filter((x) => x.name === 'Prüfjacke Schwarz')) aus.push((await owner(d, 'teil/weg', { nummer: t.nummer })).status);
aus.push((await owner(d, 'drop/weg', { id: alles.drops.find((x) => x.nr === neueNr)?.id })).status);
alles = (await owner(d, 'alles')).v;
const frei = alles.teile.filter((x) => !x.demo && x.lage === 'frei').length;
const drops = alles.drops.filter((x) => !x.demo).length;
// seit dem 08.12. stehen acht Teile im Laden (zwei Louis-Vuitton-Taschen kamen dazu)
// seit 12.12. 17 Teile in drei Drops (9 neue Teile, Drop 15 und 16)
pruefe(frei === 17 && drops === 3 && !alles.kunden.some((k) => k.mail.startsWith('pruefung-')), `Nach dem Aufräumen: 17 Teile frei, 3 Drops, keine Prüfkunden (${frei}, ${drops})`);
await browser.close();

// Kontaktbogen: Desktop-Aufnahmen auf gleiche Breite, in Zeilen
const kacheln = [];
for (const f of bilder.filter((x) => x.includes('/d-'))) {
  const b = await sharp(f).resize({ width: 900 }).toBuffer();
  const h = (await sharp(b).metadata()).height;
  kacheln.push(h >= 620 ? await sharp(b).extract({ left: 0, top: 0, width: 900, height: 620 }).toBuffer() : await sharp(b).extend({ bottom: 620 - h, background: '#f2f1ed' }).toBuffer());
}
const spalten = 3;
const zeilen = Math.ceil(kacheln.length / spalten);
await sharp({ create: { width: spalten * 910, height: zeilen * 630, channels: 3, background: '#888888' } })
  .composite(kacheln.map((input, i) => ({ input, left: (i % spalten) * 910, top: Math.floor(i / spalten) * 630 })))
  .jpeg({ quality: 84 })
  .toFile('raw/sheets/owner-d.jpg');
console.log(befunde.join('\n'));
console.log('Aufräumen:', JSON.stringify(aus));
console.log(fehler.length ? `\n${fehler.length} Fehler:\n${fehler.join('\n')}` : '\nKeine Fehler.');
process.exit(fehler.length ? 1 : 0);
