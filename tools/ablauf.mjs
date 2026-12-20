// Geht den ganzen Laden kopflos durch: Teil, Tasche, Anmeldung per Code, Kasse, Testzahlung, Danke, Konto mit Sendung und Rückgabe,
// Ränge, Gold-Vorzugang und Reservierung. Prüft dabei Fehler in der Konsole und seitlichen Überstand, legt Aufnahmen ab
// und räumt alles wieder weg, was der Lauf angelegt hat.
// Aufruf: node tools/ablauf.mjs [basis]   (Vorgabe http://localhost:4932, Server muss im Entwurf laufen)
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
import { mkdirSync, readFileSync } from 'node:fs';

const BASIS = process.argv[2] || 'http://localhost:4932';
const ORDNER = 'loop/aufnahmen/ablauf';
mkdirSync(ORDNER, { recursive: true });
mkdirSync('raw/sheets', { recursive: true });
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
const fehler = [];
const befunde = [];
// Bricht der Lauf ab, stehen die bisherigen Befunde trotzdem da
let ausgegeben = false;
process.on('exit', () => {
  if (!ausgegeben) console.log(['--- Abbruch. Bisherige Befunde:', ...befunde].join('\n'));
});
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

const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars'] });

async function seite(kontext, b, h, dpr, handy) {
  const s = await kontext.newPage();
  // Die absichtlich falsche PLZ beantwortet der Server mit 400; das ist kein Fehler der Seite
  s.on('console', (m) => m.type() === 'error' && !/status of 400/.test(m.text()) && fehler.push(`Konsole: ${m.text()}`));
  s.on('pageerror', (e) => fehler.push(`Seitenfehler: ${e}`));
  await s.setViewport({ width: b, height: h, deviceScaleFactor: dpr, isMobile: handy, hasTouch: handy });
  return s;
}
const bilder = { d: [], m: [] };
async function bild(s, art, name, ganz = false) {
  if (ganz) {
    // Erst einmal durch die ganze Seite: Spät geladene Bilder sind dann da, bevor die Aufnahme die Seite auf volle Höhe
    // streckt (sonst bleiben Reste alter Zeilen im Bild, z. B. „RQSSA“ statt „ROSSA“)
    await s.evaluate(async () => {
      for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight * 0.8) {
        scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 120));
      }
    });
    await s.evaluate(() => scrollTo(0, 0)); // sonst steht der mitlaufende Kopf mitten in der ganzen Seite
  }
  await warte(700);
  const ueber = await s.evaluate(() => document.documentElement.scrollWidth - Math.round(visualViewport?.width ?? innerWidth));
  pruefe(ueber <= 0, `${art}-${name}: kein seitlicher Überstand (${ueber})`);
  const datei = `${ORDNER}/${art}-${name}.png`;
  await s.screenshot({ path: datei, fullPage: ganz });
  bilder[art].push(datei);
}
const gehe = async (s, pfad) => {
  await s.goto(BASIS + pfad, { waitUntil: 'networkidle2', timeout: 60000 });
  await s.evaluate(() => document.fonts.ready);
};
const klick = (s, sel) => s.evaluate((q) => document.querySelector(q).click(), sel);
const text = (s, sel) => s.evaluate((q) => document.querySelector(q)?.textContent ?? '', sel);
const mail = `pruefung-${Date.now()}@tvm.test`;
// Owner-Aufrufe aus einer Seite heraus (der Owner hat sein eigenes Cookie)
const owner = (s, pfad, daten) =>
  s.evaluate(
    async (p, d) => {
      const r = await fetch('/api/owner/' + p, d === null ? {} : { method: 'POST', headers: { 'content-type': 'application/json', 'x-tvm': '1' }, body: JSON.stringify(d) });
      return { status: r.status, v: await r.json().catch(() => ({})) };
    },
    pfad,
    daten ?? null,
  );

/* ---------- Desktop: ganzer Kauf ---------- */
const k1 = await browser.createBrowserContext();
const d = await seite(k1, 1440, 900, 1, false);
await gehe(d, '/?ruhe');
await d.waitForSelector('.ware');
// Seit 12.12.: Drop 14 (7 Teile) und Drop 15 (10 Teile) laufen beide, der Katalog zeigt 17 (Umbau nach noneofus: .ware)
pruefe((await d.$$('.ware')).length === 17, 'Startseite zeigt die 17 Teile von Drop 14 und 15');
await bild(d, 'd', '01-titel');
await d.evaluate(() => document.querySelector('#drop').scrollIntoView());
await bild(d, 'd', '02-drop');
// Seit 11.12.: einmal MIT Bewegung, sonst bleibt ein Fehler im Bewegungszweig (Auslage, Pin) unsichtbar
await gehe(d, '/');
await d.waitForSelector('.ware', { timeout: 15000 }).catch(() => {});
const bewegt = await d.evaluate(() => ({ laden: !document.documentElement.classList.contains('ohne-laden'), teile: document.querySelectorAll('.ware').length, pin: Boolean(document.querySelector('.pin-spacer')) }));
pruefe(bewegt.laden && bewegt.teile === 17, 'Startseite mit Bewegung lädt den Laden (17 Teile)');
// Seit 15.12. abends (klare Fassung nach toteme): Titel aus zwei Bildhälften, die Auslage ruht, das 3D-Logo dreht sich im Kopf
const edel = await d.evaluate(() => ({ foto: (document.querySelector('.ld-held picture img')?.naturalWidth ?? 0) > 0 && document.querySelectorAll('#kats .kat').length === 4 && /^Drop \d+/.test(document.querySelector('#titel h1')?.textContent.replace('The Vintage Market: ', '').trim() ?? ''), auslageAus: document.querySelector('#auslage')?.hidden === true && !document.querySelector('#auslage [data-dazu]') }));
pruefe(edel.foto, 'Titel zeigt Foto und Drop, vier Kategorien');
pruefe(edel.auslageAus, 'Auslage ruht auf der Startseite (seit 15.12.)');
const dreht = await d.waitForSelector('.kopf .logo.dreht', { timeout: 15000 }).then(() => true, () => false);
const g1 = await d.evaluate(() => window.kopfLogo?.lage().gier);
await warte(500);
const g2 = await d.evaluate(() => window.kopfLogo?.lage().gier);
pruefe(dreht && typeof g1 === 'number' && g1 !== g2, `Kopf-Logo dreht sich (${g1?.toFixed?.(1)}° → ${g2?.toFixed?.(1)}°)`);

await gehe(d, '/teil/pirelli?ruhe');
await d.waitForSelector('.t-ansicht');
pruefe((await text(d, '#preis')).includes('349'), 'Teil-Seite zeigt den Preis');
pruefe((await text(d, '#rangzeile')).includes('314,10'), 'Teil-Seite nennt den Silber-Preis');
pruefe((await d.$$('.t-streifen figure')).length === 4, 'Teil-Seite zeigt vier Fotos');
await bild(d, 'd', '03-teil');
await bild(d, 'd', '03b-teil-ganz', true);
await klick(d, '#massknopf');
await warte(900);
await bild(d, 'd', '03c-teil-masse');
await klick(d, '[data-dazu="pirelli"]');
await d.waitForSelector('.tasche.da');
await warte(600);
pruefe(/gesperrt bis \d\d:\d\d Uhr, noch\s\d+:\d\d\sMin\./i.test(await text(d, '#tasche-liste .ta-uhr')), 'Tasche zeigt die Sperre am Teil');
await bild(d, 'd', '04-tasche');

// Zweiter Besucher: das Teil ist für ihn vergeben
const k2 = await browser.createBrowserContext();
const zwei = await seite(k2, 1440, 900, 1, false);
await gehe(zwei, '/teil/pirelli?ruhe');
await zwei.waitForSelector('.t-ansicht');
pruefe((await text(zwei, '[data-dazu="pirelli"]')) === 'Gerade vergeben', 'Zweiter Besucher sieht „Gerade vergeben“');

await gehe(d, '/kasse/?ruhe');
await d.waitForSelector('#k-form');
await bild(d, 'd', '05-kasse-vor-anmeldung');
await klick(d, '#k-an');
await d.type('#an-mail', mail);
await klick(d, '.anmelden button[data-schritt="mail"]');
await d.waitForSelector('.anmelden .entwurf:not([hidden])');
const code = await d.evaluate(() => document.querySelector('.anmelden .entwurf b').textContent);
await d.type('#an-code', code);
await klick(d, '.anmelden button[data-schritt="code"]');
await d.waitForFunction(() => document.querySelector('#k-mail')?.readOnly === true, { timeout: 8000 });
pruefe((await text(d, '#k-konto')).includes('Bronze'), 'Nach dem Code angemeldet, Rang Bronze');
pruefe(!(await text(d, '#k-hinweis')).includes('eingerechnet'), 'Bei Bronze steht nicht, ein Nachlass sei eingerechnet');
await d.type('#k-vorname', 'Ada');
await d.type('#k-nachname', 'Beispiel');
await d.type('#k-strasse', 'Prüfweg 1');
await d.type('#k-plz', '2124'); // erst falsch
await d.type('#k-ort', 'Buchholz');
await klick(d, '#k-senden');
await d.waitForSelector('.feld.falsch');
pruefe((await text(d, '.zeile .fehlertext')).includes('Postleitzahl'), 'Falsche PLZ wird an der Zeile gemeldet');
const knopfUnterkante = await d.evaluate(() => document.querySelector('#k-senden').getBoundingClientRect().bottom + scrollY);
pruefe(knopfUnterkante <= 900, `Kasse: Formular mit Bestellknopf passt in eine Bildschirmhöhe (${Math.round(knopfUnterkante)} px)`);
const versatz = await d.evaluate(() => Math.abs(document.querySelector('#k-plz').getBoundingClientRect().top - document.querySelector('#k-ort').getBoundingClientRect().top));
pruefe(versatz < 1, `PLZ und Ort stehen auch mit Fehler auf einer Höhe (${versatz})`);
await bild(d, 'd', '06-kasse-mit-fehler', true);
await d.type('#k-plz', '4');
await Promise.all([d.waitForNavigation({ waitUntil: 'networkidle2' }), klick(d, '#k-senden')]);
await d.waitForSelector('#zahlen');
// Während die Bestellung offen ist, zählt das Teil nicht mehr als zu haben
await gehe(zwei, '/?ruhe');
await zwei.waitForSelector('.ware');
pruefe((await text(zwei, '#drop-stand')).includes('16 Teile im Laden') && (await zwei.$eval('.ware[data-id="pirelli"]', (e) => e.classList.contains('vergeben'))), 'Teil an offener Bestellung zählt nicht mehr als frei (16 im Laden, Stempel am Teil)');
await bild(d, 'd', '07-zahlung');
await Promise.all([d.waitForNavigation({ waitUntil: 'networkidle2' }), klick(d, '#zahlen')]);
await d.waitForSelector('.dk');
await gehe(d, new URL(d.url()).pathname + new URL(d.url()).search + '&ruhe'); // für die Aufnahme steht das Band still
await d.waitForSelector('.dk');
pruefe((await text(d, '.rangtafel .gross')).includes('Dein 1. Kauf'), 'Danke-Seite zählt Kauf 1');
const nr = ((await text(d, '.dk-nr')).match(/TVM-\d+/) ?? [''])[0];
pruefe(Boolean(nr), `Danke-Seite nennt die Bestellnummer (${nr})`);
await bild(d, 'd', '08-danke', true);
// Dieselbe Danke-Seite am Handy
await d.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await gehe(d, new URL(d.url()).pathname + new URL(d.url()).search);
await d.waitForSelector('.dk');
await bild(d, 'm', '08-danke', true);
await d.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1, isMobile: false, hasTouch: false });

// Für alle anderen ist das Teil jetzt verkauft
await gehe(zwei, '/?ruhe');
await zwei.waitForSelector('.ware');
// Seit Drop 15 läuft, gehört das Teil zu einem älteren Drop: Der Server zeigt Verkauftes nur im laufenden Drop, also ist es weg
const nachKauf = { preis: await text(zwei, '.ware[data-id="pirelli"] [data-preis]'), stand: await text(zwei, '#drop-stand') };
pruefe((nachKauf.preis === 'Verkauft' || nachKauf.preis === '') && nachKauf.stand.includes('16 Teile im Laden'), `Verkauftes Teil ist für andere nicht mehr zu haben (${nachKauf.preis || 'aus dem Katalog'}, ${nachKauf.stand.slice(0, 20)})`);

/* ---------- Owner verschickt; Konto zeigt Sendung; Kunde meldet Rückgabe an ---------- */
const an = await owner(d, 'anmelden', { passwort: env.OWNER_PASSWORT });
pruefe(an.status === 200, 'Owner-Anmeldung für die Prüfschritte');
const raus = await owner(d, 'bestellung', { nr, aktion: 'versendet', sendung: '00340434161094042557' });
pruefe(raus.status === 200, `Bestellung ${nr} als verschickt gebucht`);
await gehe(d, '/konto/?ruhe');
await d.waitForSelector('.konto-kopf');
pruefe((await d.$$('.b-karte')).length === 1, 'Konto zeigt die Bestellung');
pruefe((await text(d, '.b-karte')).includes('00340434161094042557'), 'Konto nennt die Sendungsnummer');
pruefe((await d.$$('.b-weg li.war')).length === 2, 'Weg der Bestellung: bezahlt und verschickt sind erledigt');
await bild(d, 'd', '09-konto-unterwegs', true);
await klick(d, '[data-zurueck]');
await d.type('.b-zurueck-form input', 'Sitzt an den Schultern zu eng');
await warte(300);
await bild(d, 'd', '09b-konto-rueckgabe-formular');
await d.evaluate(() => document.querySelector('.b-zurueck-form').requestSubmit());
await d.waitForFunction(() => document.querySelector('.b-karte .b-stand')?.textContent.includes('Rückgabe'), { timeout: 8000 });
pruefe((await d.$$('.b-weg li.war')).length === 3, 'Rückgabe steht im Weg der Bestellung');
await bild(d, 'd', '09c-konto-rueckgabe', true);

/* ---------- Silber: ein angerechneter Kauf, dann der zweite Kauf mit Nachlass ---------- */
let alles = await owner(d, 'alles');
const kunde = alles.v.kunden.find((k) => k.mail === mail);
pruefe(!!kunde, 'Prüfkunde steht im Dashboard');
await owner(d, 'kunde', { id: kunde.id, gutschrift: 1 });
await gehe(d, '/teil/keepall?ruhe');
await d.waitForSelector('.t-ansicht');
pruefe((await text(d, '#preis')).includes('674,10'), 'Silber: 10 % am Preis auf der Teil-Seite');
await bild(d, 'd', '10-teil-silber');
await klick(d, '[data-dazu="keepall"]');
await d.waitForSelector('.tasche.da');
await warte(600);
await bild(d, 'd', '10b-tasche-silber');
await gehe(d, '/kasse/?ruhe');
await d.waitForSelector('#k-form');
pruefe((await text(d, '#z-rechnung')).includes('Silber: 10 % auf alles') && (await text(d, '#z-rechnung')).includes('−'), 'Kasse zieht den Silber-Nachlass als eigene Zeile ab');
await d.evaluate(() => {
  const setze = (id, wert) => {
    const e = document.querySelector(id);
    if (!e.value) e.value = wert;
  };
  setze('#k-vorname', 'Ada');
  setze('#k-nachname', 'Beispiel');
  setze('#k-strasse', 'Prüfweg 1');
  setze('#k-plz', '21244');
  setze('#k-ort', 'Buchholz');
});
await bild(d, 'd', '10c-kasse-silber');
await Promise.all([d.waitForNavigation({ waitUntil: 'networkidle2' }), klick(d, '#k-senden')]);
await d.waitForSelector('#zahlen');
await bild(d, 'd', '10d-zahlung-silber');
await Promise.all([d.waitForNavigation({ waitUntil: 'networkidle2' }), klick(d, '#zahlen')]);
await d.waitForSelector('.dk');
await gehe(d, new URL(d.url()).pathname + new URL(d.url()).search + '&ruhe');
await d.waitForSelector('.dk');
pruefe((await text(d, '.rangtafel .gross')).includes('Dein 3. Kauf'), 'Danke-Seite zählt Kauf 3 (zwei echte, einer angerechnet)');
pruefe((await text(d, '.rechnung')).includes('Silber: 10 % auf alles'), 'Danke-Seite nennt den Nachlass mit demselben Wortlaut wie Kasse und Tasche');
await bild(d, 'd', '10e-danke-silber', true);

/* ---------- Gold: Vorzugang und Reservierung. Die Ladenuhr steht dafür am Donnerstagabend vor Drop 15. ---------- */
const drop15 = alles.v.drops.find((x) => x.nr === 15);
pruefe(!!drop15 && alles.v.teile.some((x) => x.id === 'lv-set' && x.drop === 15), 'Drop 15 mit dem Reise-Set ist da');
try {
  const uhr = await owner(d, 'uhr', { jetzt: drop15.start - 21 * 3600 - 45 * 60 });
  pruefe(uhr.status === 200, 'Ladenuhr auf den Vorabend von Drop 15 gestellt');

  // Bronze sieht nur den Hinweis, mit Tag, Uhrzeit und Countdown
  await gehe(zwei, '/?ruhe');
  await zwei.waitForSelector('.ware');
  const vorabBronze = await text(zwei, '#vorab');
  pruefe(vorabBronze.includes('läuft schon für Gold') && vorabBronze.includes('Freitag') && vorabBronze.includes('18 Uhr'), 'Bronze sieht, dass Drop 15 für Gold läuft, mit Tag, Uhrzeit und Countdown');
  pruefe((await zwei.$$('.ware')).length === 7, 'Bronze sieht die Teile von Drop 15 noch nicht');
  pruefe((await text(zwei, '#drop-stand')).includes('Drop 14'), 'Der Kopf nennt weiter Drop 14');
  await zwei.evaluate(() => document.querySelector('#drop').scrollIntoView());
  await bild(zwei, 'd', '11-vorzugang-bronze');

  // Das Prüfkonto wird Gold: drei Käufe angerechnet, zwei echte
  await owner(d, 'kunde', { id: kunde.id, gutschrift: 3 });
  await gehe(d, '/?ruhe');
  await d.waitForSelector('.ware');
  pruefe((await text(d, '#vorab')).includes('Gold-Vorzugang'), 'Gold sieht den Vorzugang');
  pruefe((await d.$$('.ware')).length === 17, 'Gold sieht die 10 Teile aus Drop 15');
  pruefe((await text(d, '#drop-stand')).includes('Drop 14'), 'Auch für Gold nennt der Kopf Drop 14');
  pruefe((await text(d, '.ware[data-id="lv-set"] [data-preis]')).includes('Gold'), 'Gold: Nachlass am Preis im Raster');
  await d.evaluate(() => document.querySelector('#drop').scrollIntoView());
  await bild(d, 'd', '12-vorzugang-gold');
  await gehe(d, '/teil/lv-set?ruhe');
  await d.waitForSelector('.t-ansicht');
  pruefe((await text(d, '#rangzeile')).includes('Für alle anderen öffnet Drop 15 am Freitag'), 'Teil-Seite sagt, wann der Drop für alle öffnet');
  pruefe(await d.evaluate(() => !document.querySelector('#halte').hidden), 'Gold: Reservieren ist da');
  await bild(d, 'd', '13-teil-gold');
  await klick(d, '#halte');
  await d.waitForFunction(() => document.querySelector('#halte')?.getAttribute('aria-pressed') === 'true', { timeout: 8000 });
  await bild(d, 'd', '13b-teil-reserviert');

  // In Drop 14 hat Gold eine eigene Reservierung: erst auf die Soft Shell, dann umlegen auf die Stone-Jacke
  await gehe(d, '/teil/softshell?ruhe');
  await d.waitForSelector('.t-ansicht');
  await klick(d, '#halte');
  await d.waitForFunction(() => document.querySelector('#halte')?.getAttribute('aria-pressed') === 'true', { timeout: 8000 });
  await gehe(d, '/teil/stone-grau?ruhe');
  await d.waitForSelector('.t-ansicht');
  pruefe((await text(d, '#halte')).includes('hierher umlegen'), 'Gold: auf einem anderen Teil desselben Drops steht „Reservierung hierher umlegen“');
  await bild(d, 'd', '13c-teil-umlegen');
  await klick(d, '#halte');
  await d.waitForFunction(() => document.querySelector('#halte')?.getAttribute('aria-pressed') === 'true', { timeout: 8000 });

  // Für alle anderen: das reservierte Teil ist vergeben, das Teil aus Drop 15 gibt es noch nicht
  const drei = await seite(await browser.createBrowserContext(), 1440, 900, 1, false);
  await gehe(drei, '/teil/stone-grau?ruhe');
  await drei.waitForSelector('.t-ansicht');
  pruefe((await text(drei, '#lage')).includes('Gold-Kunden reserviert'), 'Andere sehen das reservierte Teil als reserviert');
  await bild(drei, 'd', '13d-teil-reserviert-fuer-andere');
  await gehe(drei, '/teil/lv-set?ruhe');
  pruefe((await text(drei, '.leer-seite h1')).includes('nicht mehr da'), 'Ohne Gold ist das Teil aus Drop 15 nicht zu sehen');

  await gehe(d, '/konto/?ruhe');
  await d.waitForSelector('.konto-kopf');
  pruefe((await d.$$('#res-h ~ .b-liste .b-karte')).length === 2, 'Konto zeigt beide Reservierungen, eine je Drop');
  pruefe((await text(d, '.rangtafel')).includes('3 angerechnet'), 'Konto sagt, wie viele Käufe angerechnet sind');
  await bild(d, 'd', '14-konto-gold', true);
} catch (e) {
  // den eigentlichen Fehler zeigen; sonst überdeckt ihn ein Folgefehler beim Aufräumen
  console.log(`--- Fehler im Gold-Teil: ${e?.message ?? e}`);
  throw e;
} finally {
  // Uhr zurück, auch wenn unterwegs etwas schiefging; den Status prüfen, nicht nur absenden. Aus einer frischen Seite
  // im selben Kontext (gleiches Owner-Cookie): Die alte kann nach einem Abbruch abgehängt sein („detached Frame“).
  const r = await k1.newPage();
  await r.goto(BASIS + '/rechtliches/', { waitUntil: 'domcontentloaded' });
  const zurueck = await owner(r, 'uhr', {});
  await owner(r, 'kunde', { id: kunde.id, gutschrift: 0 });
  await r.close();
  pruefe(zurueck.status === 200, 'Die Ladenuhr läuft wieder echt');
}

/* ---------- Handy ---------- */
const k3 = await browser.createBrowserContext();
const m = await seite(k3, 390, 800, 2, true);
await gehe(m, '/?ruhe');
await m.waitForSelector('.ware');
await bild(m, 'm', '01-titel');
await m.evaluate(() => document.querySelector('#drop').scrollIntoView());
await bild(m, 'm', '02-drop');
await gehe(m, '/teil/kapuze?ruhe');
await m.waitForSelector('.t-ansicht');
const knopfUnten = await m.evaluate(() => document.querySelector('[data-dazu]').getBoundingClientRect().bottom + scrollY);
pruefe(knopfUnten < 1600, `Handy: Kaufknopf liegt in den ersten zwei Bildschirmhöhen (${Math.round(knopfUnten)} px)`);
await bild(m, 'm', '03-teil', true);
pruefe(await m.evaluate(() => document.querySelector('#streifen').children[1].getBoundingClientRect().left < innerWidth - 20), 'Handy: das zweite Foto schaut rechts herein');
await m.evaluate(() => document.querySelector('#streifen').scrollTo({ left: innerWidth }));
await warte(500);
await bild(m, 'm', '03b-teil-zweites-foto');
await klick(m, '[data-dazu="kapuze"]');
await m.waitForSelector('.tasche.da');
await bild(m, 'm', '04-tasche');
await gehe(m, '/kasse/?ruhe');
await m.waitForSelector('#k-form');
pruefe(await m.evaluate(() => document.querySelector('#z-kurz').getBoundingClientRect().height < 30), 'Handy-Kasse: die Summe steht in einer Zeile');
const reihenfolge = await m.evaluate(() => document.querySelector('#k-senden').getBoundingClientRect().top > document.querySelector('#k-land').getBoundingClientRect().bottom);
pruefe(reihenfolge, 'Handy: der Bestellknopf steht unter den Adressfeldern');
await bild(m, 'm', '05-kasse', true);
await gehe(m, '/konto/?ruhe');
await m.waitForSelector('.anmelden');
await bild(m, 'm', '06-konto', true);
await gehe(m, '/rechtliches/?ruhe');
await bild(m, 'm', '07-recht');

/* ---------- Aufräumen: Testbestellungen und Prüfkunde ---------- */
await owner(d, 'bestellung', { nr, aktion: 'erstattet', zurueck: true });
const weg = [(await owner(d, 'test-weg', {})).status];
await m.evaluate(() => fetch('/api/tasche/weg', { method: 'POST', headers: { 'content-type': 'application/json', 'x-tvm': '1' }, body: JSON.stringify({ id: 'kapuze' }) }));
const ende = await owner(d, 'alles');
const frei = ende.v.teile.filter((t) => !t.demo && t.lage === 'frei').length;
pruefe(frei === 17 && ende.v.drops.filter((x) => !x.demo).length === 3 && !ende.v.kunden.some((k) => k.mail.startsWith('pruefung-')), `Nach dem Aufräumen: 17 Teile frei, 3 Drops, kein Prüfkunde (${frei}, ${ende.v.drops.filter((x) => !x.demo).length})`);
await owner(d, 'abmelden', {});
await browser.close();

/* ---------- Kontaktbögen ---------- */
for (const [art, hoehe] of [
  ['d', 620],
  ['m', 760],
]) {
  const teile = [];
  let x = 0;
  for (const f of bilder[art]) {
    const buf = await sharp(f).resize({ height: hoehe }).toBuffer();
    const meta = await sharp(buf).metadata();
    teile.push({ input: buf, left: x, top: 0 });
    x += meta.width + 10;
  }
  await sharp({ create: { width: x, height: hoehe, channels: 3, background: '#888888' } }).composite(teile).jpeg({ quality: 84 }).toFile(`raw/sheets/ablauf-${art}.jpg`);
}
ausgegeben = true;
console.log(befunde.join('\n'));
console.log('Aufräumen:', JSON.stringify(weg));
console.log(fehler.length ? `\n${fehler.length} Fehler:\n${fehler.join('\n')}` : '\nKeine Fehler.');
process.exit(fehler.length ? 1 : 0);
