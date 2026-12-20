// Owner-Dashboard: Übersicht mit Zahlen, Bestellungen, Drops, Teile, Kunden, Post, Einstellungen.
// Ein Aufruf holt den ganzen Stand; nach jeder Änderung wird neu geholt und neu gezeichnet.
import * as api from './api';
import { saeulen, type Punkt } from './diagramm';
import { zeichneEditor } from './editor';

const app = document.querySelector<HTMLElement>('#app')!;
const NAMEN = ['Bronze', 'Silber', 'Gold'];
const TAG = 86400;
const JE_SEITE = 25;
const esc = (s: string) => s.replace(/[&<>"']/g, (z) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[z]!);
const euro = (cent: number) => `${(cent / 100).toLocaleString('de-DE', cent % 100 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : {})} €`;
const datum = (s: number) => new Date(s * 1000).toLocaleDateString('de-DE', { day: 'numeric', month: 'short', year: 'numeric' });
const zeit = (s: number) => new Date(s * 1000).toLocaleString('de-DE', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const uhr = (s: number) => new Date(s * 1000).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
const prozent = (teil: number, ganz: number) => (ganz ? `${Math.round((teil / ganz) * 100)} %` : '–');
const mehrzahl = (n: number, eins: string, viele: string) => `${n.toLocaleString('de-DE')} ${n === 1 ? eins : viele}`;

let d: api.Alles;
let zeitraum = Number(localStorage.getItem('tvm-o-zeitraum') ?? 14); // Tage; 0 = alles
let mitDemo = localStorage.getItem('tvm-o-demo') !== '0';
type BestFilter = 'versand' | 'unterwegs' | 'zugestellt' | 'rueckgabe' | 'alle' | 'storniert';
let bestFilter: BestFilter = 'versand';
let offeneBestellung: string | null = null;
let offenerDrop: number | 'neu' | null = null;
let teilFilter = { drop: 0, lage: '', suche: '' };
let kundenSuche = '';
let offenerKunde: number | null = null;
let offenePost: number | null = null;
const gezeigt: Record<string, number> = {}; // wie viele Zeilen einer langen Liste zu sehen sind

const ZEICHEN: Record<string, string> = {
  uebersicht: '<path d="M3 13V8m5 5V3m5 10V6"/>',
  bestellungen: '<path d="M2.5 5 8 2l5.5 3v6L8 14l-5.5-3zM2.5 5 8 8l5.5-3M8 8v6"/>',
  drops: '<circle cx="8" cy="8" r="5.5"/><path d="M8 5v3l2 1.5"/>',
  teile: '<path d="M8 6.2c0-1.6 2-1.4 2-2.7a2 2 0 0 0-4 0M8 6.2l5.6 4.3c.6.5.3 1.5-.5 1.5H2.9c-.8 0-1.1-1-.5-1.5z"/>',
  kunden: '<circle cx="8" cy="5.5" r="2.5"/><path d="M3 13.5c.6-2.6 2.6-4 5-4s4.4 1.4 5 4"/>',
  post: '<rect x="2" y="3.5" width="12" height="9" rx="1.5"/><path d="m2.5 4.5 5.5 4 5.5-4"/>',
  einstellungen: '<path d="M2 5h7m3 0h2M2 11h2m3 0h7"/><circle cx="10.5" cy="5" r="1.5"/><circle cx="5.5" cy="11" r="1.5"/>',
};
const SEITEN: [string, string][] = [
  ['uebersicht', 'Übersicht'],
  ['bestellungen', 'Bestellungen'],
  ['drops', 'Drops'],
  ['teile', 'Teile'],
  ['kunden', 'Kunden'],
  ['post', 'Drop-Alarm und Post'],
  ['einstellungen', 'Einstellungen'],
];
const seite = () => location.hash.slice(1).split('/')[0] || 'uebersicht';
const unterseite = () => location.hash.slice(1).split('/')[1] ?? '';

/* ---------- Meldung ---------- */
let meldungAus = 0;
function sage(text: string, fehler = false) {
  const el = document.querySelector<HTMLElement>('#meldung');
  if (!el) return;
  el.textContent = text;
  el.className = `meldung da${fehler ? ' fehler' : ''}`;
  clearTimeout(meldungAus);
  meldungAus = window.setTimeout(() => el.classList.remove('da'), fehler ? 7000 : 3200);
}
async function tue(tat: () => Promise<unknown>, erfolg?: string) {
  try {
    await tat();
    await lade();
    if (erfolg) sage(erfolg);
    return true;
  } catch (e) {
    if (e instanceof api.Fehler && e.status === 401) return void zeichneAnmeldung();
    sage(e instanceof api.Fehler ? e.text : 'Das hat nicht geklappt.', true);
    return false;
  }
}

/* ---------- Zustände: immer Punkt und Wort. Schwarz steht, Rose bewegt sich oder braucht einen Handgriff, Grau ruht. ---------- */
type Art = 'steht' | 'tun' | 'ruht';
const marke = (wort: string, art: Art) => `<span class="zustand ${art}"><i aria-hidden="true"></i>${wort}</span>`;
const STAND: Record<api.Bestellung['status'], [string, Art]> = {
  offen: ['Wartet auf Zahlung', 'ruht'],
  bezahlt: ['Zu versenden', 'tun'],
  versendet: ['Unterwegs', 'steht'],
  zugestellt: ['Zugestellt', 'steht'],
  rueckgabe: ['Rückgabe angemeldet', 'tun'],
  erstattet: ['Erstattet', 'ruht'],
  storniert: ['Storniert', 'ruht'],
  klaerung: ['Zu klären', 'tun'],
};
const LAGE: Record<api.Teil['lage'], [string, Art]> = {
  frei: ['Im Laden', 'steht'],
  tasche: ['In einer Tasche', 'tun'],
  reserviert: ['Reserviert', 'tun'],
  kasse: ['An der Kasse', 'tun'],
  verkauft: ['Verkauft', 'ruht'],
  entwurf: ['Entwurf', 'ruht'],
};

/* ---------- Abgeleitete Daten ---------- */
const zaehlt = (b: api.Bestellung) => ['bezahlt', 'versendet', 'zugestellt', 'rueckgabe'].includes(b.status);
const sichtbar = <T extends { demo: boolean }>(liste: T[]) => (mitDemo ? liste : liste.filter((x) => !x.demo));
const bestellungen = () => sichtbar(d.bestellungen);
const laufenderDrop = () => d.drops.filter((x) => !x.demo && x.start <= d.jetzt).sort((a, b) => b.start - a.start)[0] ?? null;
const naechsterDrop = () => d.drops.filter((x) => x.start > d.jetzt).sort((a, b) => a.start - b.start)[0] ?? null;
const tagVon = (s: number) => {
  const t = new Date(s * 1000);
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
};
/** Ganze Kalendertage bis zu einem Zeitpunkt: heute 0, morgen 1. */
const tageBis = (s: number) => Math.round((new Date(`${tagVon(s)}T12:00`).getTime() - new Date(`${tagVon(d.jetzt)}T12:00`).getTime()) / (TAG * 1000));
const waren = (l: api.Bestellung[]) => l.reduce((a, b) => a + b.posten.reduce((x, p) => x + p.bezahlt, 0), 0);
function dropStand(x: api.Drop) {
  const teile = d.teile.filter((t) => t.dropId === x.id && t.status !== 'entwurf');
  const posten = d.bestellungen.filter(zaehlt).flatMap((b) => b.posten.filter((p) => p.drop === x.nr).map((p) => ({ p, b })));
  return {
    teile: teile.length,
    verkauft: teile.filter((t) => t.status === 'verkauft').length,
    gehalten: teile.filter((t) => ['tasche', 'reserviert', 'kasse'].includes(t.lage)).length,
    entwurf: d.teile.filter((t) => t.dropId === x.id && t.status === 'entwurf').length,
    umsatz: posten.reduce((a, { p }) => a + p.bezahlt, 0),
    ersterTag: posten.filter(({ b }) => (b.bezahlt ?? 0) <= x.start + TAG).length,
  };
}
/** Rohertrag: Verkaufspreis minus Einkauf, für alle Teile, an denen ein Einkaufspreis steht. */
function ertrag(l: api.Bestellung[]) {
  const einkauf = new Map(d.teile.map((t) => [t.id, t.einkauf]));
  let gewinn = 0;
  let basis = 0;
  l.forEach((b) =>
    b.posten.forEach((p) => {
      const e = einkauf.get(p.id);
      if (e === null || e === undefined) return;
      gewinn += p.bezahlt - e;
      basis += p.bezahlt;
    }),
  );
  return { gewinn, basis };
}
/** Bei wem ein Teil gerade liegt und wie lange noch. */
function halter(t: api.Teil) {
  const bis = t.bis ? (tagVon(t.bis) === tagVon(d.jetzt) ? `bis ${uhr(t.bis)} Uhr` : `bis ${zeit(t.bis)}`) : '';
  if (t.lage === 'reserviert') return `für ${esc(t.haltKunde ?? 'einen Gold-Kunden')} ${bis}`;
  if (t.lage === 'kasse') return `${t.kasseNr ?? 'offene Bestellung'} ${bis}`;
  if (t.lage === 'tasche') return bis;
  return '';
}
const mehrKnopf = (name: string, alle: number) => (alle > (gezeigt[name] ?? JE_SEITE) ? `<div class="mehr"><button class="knopf zweit" data-akt="mehr" data-liste="${name}">Weitere ${Math.min(JE_SEITE, alle - (gezeigt[name] ?? JE_SEITE))} zeigen</button><span>${gezeigt[name] ?? JE_SEITE} von ${alle}</span></div>` : '');
/** Kleine Verlaufslinie für eine Kennzahl. */
function verlauf(werte: number[]) {
  const max = Math.max(...werte, 1e-9);
  if (werte.length < 2 || !werte.some((w) => w > 0)) return '<svg class="verlauf" viewBox="0 0 72 22" aria-hidden="true"><path d="M1 20.5h70" /></svg>';
  const pkt = werte.map((w, i) => `${(1 + (i / (werte.length - 1)) * 70).toFixed(1)} ${(20.5 - (w / max) * 18).toFixed(1)}`).join('L');
  return `<svg class="verlauf" viewBox="0 0 72 22" aria-hidden="true"><path d="M${pkt}" /></svg>`;
}

/* ---------- Gerüst ---------- */
function geruest(inhalt: string) {
  const offen = bestellungen().filter((b) => ['bezahlt', 'klaerung', 'rueckgabe'].includes(b.status)).length;
  return `
    <aside class="seitenleiste">
      <a class="hausmarke" href="#uebersicht"><img src="/logo/tvm-180.png" alt="" width="28" height="28" /><span>The Vintage Market</span></a>
      <nav aria-label="Bereiche">${SEITEN.map(([k, wort]) => `<a href="#${k}" ${seite() === k ? 'aria-current="page"' : ''}><svg viewBox="0 0 16 16" aria-hidden="true">${ZEICHEN[k]}</svg><span>${wort}</span>${k === 'bestellungen' && offen ? `<b class="zahl" title="zu versenden, zu klären oder Rückgabe">${offen}</b>` : ''}</a>`).join('')}</nav>
      <div class="unten"><a href="/" target="_blank" rel="noopener">Zum Laden</a><button data-akt="abmelden">Abmelden</button></div>
    </aside>
    <main class="inhalt" id="inhalt">${
      d.konfig.demo
        ? `<p class="demohinweis">${mitDemo ? 'Demodaten sind eingeblendet: drei vergangene Drops mit erfundenen Verkäufen, damit die Zahlen etwas zeigen.' : 'Demodaten sind ausgeblendet.'} <button class="textknopf" data-akt="demo-schalter">${mitDemo ? 'Ausblenden' : 'Einblenden'}</button><button class="textknopf" data-akt="demo-weg">Endgültig entfernen</button></p>`
        : ''
    }${inhalt}</main>
    <div class="meldung" id="meldung" role="status" aria-live="polite"></div>`;
}
const kopf = (titel: string, rechts = '') => `<div class="kopfleiste"><h1>${titel}</h1><div class="kopf-rechts">${rechts}</div></div>`;
const reiter = <T extends string>(akt: string, wahl: readonly (readonly [T, string, number?])[], an: T, label: string) =>
  `<div class="reiter" role="group" aria-label="${label}">${wahl.map(([k, wort, n]) => `<button data-akt="${akt}" data-f="${k}" aria-pressed="${an === k}">${wort}${n === undefined ? '' : `<small>${n}</small>`}</button>`).join('')}</div>`;

/* ---------- Übersicht ---------- */
function uebersicht() {
  const best = bestellungen().filter(zaehlt);
  const tage = zeitraum || 28;
  const seit = zeitraum ? d.jetzt - zeitraum * TAG : 0;
  const davor = zeitraum ? seit - zeitraum * TAG : 0;
  const drin = best.filter((b) => (b.bezahlt ?? 0) >= seit);
  const vorher = zeitraum ? best.filter((b) => (b.bezahlt ?? 0) >= davor && (b.bezahlt ?? 0) < seit) : [];
  const besuche = (von: number, bis: number) => d.besuche.filter((x) => x.tag >= tagVon(von) && x.tag < tagVon(bis + TAG)).reduce((a, x) => a + x.zahl, 0);
  const bes = besuche(seit || d.jetzt - 120 * TAG, d.jetzt);
  const besVor = zeitraum ? besuche(davor, seit - TAG) : 0;
  const delta = (jetzt: number, alt: number) => {
    if (!zeitraum) return '';
    if (!alt) return `<span class="delta" title="In den ${zeitraum} Tagen davor gab es nichts zum Vergleichen">${jetzt ? 'neu' : '–'}</span>`;
    const p = Math.round(((jetzt - alt) / alt) * 100);
    return `<span class="delta ${p < 0 ? 'runter' : ''}" title="gegenüber den ${zeitraum} Tagen davor">${p < 0 ? '▼' : '▲'} ${Math.abs(p)} %</span>`;
  };
  // Tagesreihen für die Verlaufslinien
  const reihe = (f: (l: api.Bestellung[], tag: string) => number) => {
    const aus: number[] = [];
    for (let i = tage - 1; i >= 0; i--) {
      const tag = tagVon(d.jetzt - i * TAG);
      aus.push(f(best.filter((b) => tagVon(b.bezahlt ?? 0) === tag), tag));
    }
    return aus;
  };
  const besucheJeTag = new Map(d.besuche.map((x) => [x.tag, x.zahl]));
  const e = ertrag(drin);
  const eVor = ertrag(vorher);
  const schnitt = (l: api.Bestellung[]) => (l.length ? Math.round(waren(l) / l.length) : 0);
  const versandSumme = drin.reduce((a, b) => a + b.versand, 0);
  const kz = (wort: string, wert: string, d1: string, werte: number[], unter = '') => `<div class="kz"><span class="kz-wort">${wort}</span><div class="kz-zeile"><b>${wert}</b>${d1}</div>${verlauf(werte)}${unter ? `<span class="kz-unter">${unter}</span>` : ''}</div>`;

  const lauf = laufenderDrop();
  const naechster = naechsterDrop();
  const zuVersenden = bestellungen().filter((b) => b.status === 'bezahlt');
  const rueckgaben = bestellungen().filter((b) => b.status === 'rueckgabe');
  const ohneTeile = naechster && dropStand(naechster).teile === 0;
  // Zu tun: das, was heute Aufmerksamkeit braucht
  const aufgaben = [
    zuVersenden.length ? `<a href="#bestellungen"><span><b>${mehrzahl(zuVersenden.length, 'Bestellung', 'Bestellungen')}</b> zu versenden</span></a>` : '',
    rueckgaben.length ? `<a href="#bestellungen" data-akt="best-filter" data-f="rueckgabe"><span><b>${mehrzahl(rueckgaben.length, 'Rückgabe', 'Rückgaben')}</b> angemeldet: Etikett schicken, nach Eingang erstatten</span></a>` : '',
    d.bestellungen.some((b) => b.status === 'klaerung') ? `<a href="#bestellungen"><span><b>Zahlung zu klären:</b> Geld kam nach der Frist</span></a>` : '',
    naechster && ohneTeile ? `<a href="#teile/neu"><span><b>Drop ${naechster.nr}</b> startet ${zeit(naechster.start)} und hat noch keine Teile</span></a>` : '',
    naechster && !naechster.alarmGesendet && naechster.start - d.jetzt < 2 * TAG && !ohneTeile ? `<a href="#post"><span><b>Drop-Alarm für Drop ${naechster.nr}</b> ist noch nicht raus</span></a>` : '',
    d.konfig.zahlung === 'test' ? `<a href="#einstellungen"><span><b>Zahlung im Testmodus:</b> Es ist noch kein Zahlungsanbieter angeschlossen</span></a>` : '',
    !d.konfig.mailAn ? `<a href="#einstellungen"><span><b>Mails bleiben im Postausgang:</b> Es ist noch kein Mail-Dienst angeschlossen</span></a>` : '',
  ].filter(Boolean);

  // Jetzt im Laden, so wie der Laden es zeigt (seit 13.12.): freie und gehaltene Teile aus allen gestarteten Drops,
  // im Gold-Fenster auch der nächste; Verkauftes nur aus dem laufenden Drop. Vorher zählte nur der laufende Drop,
  // dann fehlten die Reste früherer Drops, obwohl sie im Laden stehen.
  const offeneDrops = d.drops.filter((x) => !x.demo && x.start - d.regeln.frueherStunden * 3600 <= d.jetzt);
  const imLaden = d.teile.filter((t) => !t.demo && t.status !== 'entwurf' && offeneDrops.some((x) => x.id === t.dropId) && (t.lage !== 'verkauft' || t.dropId === lauf?.id));
  const reste = imLaden.filter((t) => t.dropId !== lauf?.id && !offeneDrops.some((x) => x.id === t.dropId && x.start > d.jetzt)).length;
  const goldFenster = offeneDrops.filter((x) => x.start > d.jetzt);
  const ladenSatz = [
    lauf ? `Drop ${lauf.nr} läuft` : 'Kein Drop läuft',
    ...goldFenster.map((x) => `Drop ${x.nr} (nur Gold)`),
  ].join(', ') + (reste ? `, dazu ${reste} ${reste === 1 ? 'Teil' : 'Teile'} aus früheren Drops` : '');
  const zahlLage = (l: string[]) => imLaden.filter((t) => l.includes(t.lage)).length;
  const gehalten = imLaden.filter((t) => ['tasche', 'reserviert', 'kasse'].includes(t.lage));

  // Ränge der Kunden und ihr Anteil am Umsatz
  const kunden = sichtbar(d.kunden).filter((k) => k.kaeufe > 0);
  const umsatzAlle = kunden.reduce((a, k) => a + k.umsatz, 0);
  const raenge = [0, 1, 2].map((s) => {
    const l = kunden.filter((k) => k.stufe === s);
    return { name: NAMEN[s], zahl: l.length, umsatz: l.reduce((a, k) => a + k.umsatz, 0) };
  });
  // Marken nach Umsatz im Zeitraum
  const marken = new Map<string, number>();
  drin.forEach((b) => b.posten.forEach((p) => marken.set(p.marke, (marken.get(p.marke) ?? 0) + p.bezahlt)));
  const top = [...marken.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  const gefragt = d.teile
    .filter((t) => t.status === 'frei' && !t.demo && t.dropStart <= d.jetzt)
    .sort((a, b) => b.aufrufe - a.aufrufe)
    .slice(0, 5);
  const dropListe = sichtbar(d.drops)
    .filter((x) => x.start <= d.jetzt)
    .slice(0, 5);
  const rang = (wort: string, wert: string, anteil: number, unter = '') => `<li><i style="width:${Math.max(anteil > 0 ? 1.5 : 0, anteil * 100)}%"></i><span>${wort}${unter ? `<small>${unter}</small>` : ''}</span><b>${wert}</b></li>`;

  return `
    ${kopf(
      'Übersicht',
      `${reiter(
        'zeitraum',
        [
          ['7', '7 Tage'],
          ['14', '14 Tage'],
          ['28', '28 Tage'],
          ['0', 'Alles'],
        ] as const,
        String(zeitraum) as '7',
        'Zeitraum',
      )}<a class="knopf" href="#teile/neu">Neues Teil</a>`,
    )}
    <div class="zweier">
      <section class="tafel"><header><h2>Zu tun</h2></header>${aufgaben.length ? `<ul class="aufgaben">${aufgaben.map((a) => `<li>${a}</li>`).join('')}</ul>` : '<p class="leer">Nichts offen. Neue Bestellungen und Rückgaben erscheinen hier von selbst.</p>'}</section>
      <section class="tafel"><header><h2>Jetzt im Laden</h2><p>${ladenSatz}</p></header>
        <dl class="lagezeile"><div><dt>Frei</dt><dd>${zahlLage(['frei'])}</dd></div><div><dt>In Taschen</dt><dd>${zahlLage(['tasche'])}</dd></div><div><dt>An der Kasse</dt><dd>${zahlLage(['kasse'])}</dd></div><div><dt>Reserviert</dt><dd>${zahlLage(['reserviert'])}</dd></div><div><dt>Verkauft</dt><dd>${zahlLage(['verkauft'])}</dd></div></dl>
        ${
          gehalten.length
            ? `<table class="liste halt"><tbody>${gehalten.map((t) => `<tr class="klickbar" data-akt="teil-auf" data-nummer="${t.nummer}" tabindex="0"><td class="bildzelle">${t.bildKlein ? `<img src="${esc(t.bildKlein)}" alt="" />` : ''}</td><td class="kurz"><b>${esc(t.marke)}</b> ${esc(t.name)}</td><td>${marke(LAGE[t.lage][0], LAGE[t.lage][1])}</td><td class="r grau">${halter(t)}</td></tr>`).join('')}</tbody></table>`
            : '<p class="leer">Gerade liegt nichts in einer Tasche, nichts ist an der Kasse, nichts ist reserviert.</p>'
        }
      </section>
    </div>
    <section class="tafel kennzahlen" aria-label="Kennzahlen ${zeitraum ? `der letzten ${zeitraum} Tage` : 'über alles'}">
      ${kz('Warenumsatz', euro(waren(drin)), delta(waren(drin), waren(vorher)), reihe((l) => waren(l)), versandSumme ? `dazu ${euro(versandSumme)} Versand` : '')}
      ${kz('Bestellungen', drin.length.toLocaleString('de-DE'), delta(drin.length, vorher.length), reihe((l) => l.length))}
      ${kz('Bestellwert im Schnitt', drin.length ? euro(schnitt(drin)) : '–', delta(schnitt(drin), schnitt(vorher)), reihe((l) => schnitt(l)))}
      ${kz('Besuche', bes.toLocaleString('de-DE'), delta(bes, besVor), reihe((_, tag) => besucheJeTag.get(tag) ?? 0), bes ? `${((drin.length / bes) * 100).toLocaleString('de-DE', { maximumFractionDigits: 1 })} % kaufen` : '')}
      ${kz('Rohertrag', e.basis ? euro(e.gewinn) : '–', e.basis ? delta(e.gewinn, eVor.gewinn) : '', reihe((l) => ertrag(l).gewinn), e.basis ? `${prozent(e.gewinn, e.basis)} Marge` : 'Einkauf am Teil eintragen')}
    </section>
    <div class="zweier">
      <section class="tafel"><header><h2>Warenumsatz je Tag</h2><p>Bezahlte Bestellungen, mit den Starts der Drops.</p></header><div id="d-umsatz"></div></section>
      <section class="tafel"><header><h2>Besuche je Tag</h2><p>Neue Sitzungen im Laden. Gezählt wird nur die Zahl, kein Profil.</p></header><div id="d-besuche"></div></section>
      <section class="tafel"><header><h2>Drops</h2><p>Wie viel verkauft ist und wie viel davon am ersten Tag.</p></header>
        ${
          dropListe.length
            ? `<table class="liste"><thead><tr><th>Drop</th><th class="r">Verkauft</th><th class="r">Quote</th><th class="r">Erster Tag</th><th class="r">Warenumsatz</th></tr></thead><tbody>${dropListe
                .map((x) => {
                  const s = dropStand(x);
                  return `<tr><td><b>Drop ${x.nr}</b> <span class="grau">${datum(x.start)}</span></td><td class="r">${s.verkauft} von ${s.teile}</td><td class="r">${prozent(s.verkauft, s.teile)}</td><td class="r">${prozent(s.ersterTag, s.teile)}</td><td class="r">${euro(s.umsatz)}</td></tr>`;
                })
                .join('')}</tbody></table>`
            : '<p class="leer">Noch kein Drop gestartet.</p>'
        }
      </section>
      <section class="tafel"><header><h2>Kunden nach Rang</h2><p>Käufer je Rang und ihr Anteil am Umsatz.</p></header>
        ${kunden.length ? `<ul class="rangliste">${raenge.map((r) => rang(r.name, prozent(r.umsatz, umsatzAlle), umsatzAlle ? r.umsatz / umsatzAlle : 0, mehrzahl(r.zahl, 'Käufer', 'Käufer'))).join('')}</ul>` : '<p class="leer">Noch keine Käufer. Ränge zählen ab der ersten bezahlten Bestellung.</p>'}
      </section>
      <section class="tafel"><header><h2>Marken nach Umsatz</h2><p>${zeitraum ? `In den letzten ${zeitraum} Tagen.` : 'Über alle Bestellungen.'}</p></header>
        ${top.length ? `<ul class="rangliste">${top.map(([m, u]) => rang(esc(m), euro(u), u / top[0][1])).join('')}</ul>` : '<p class="leer">In diesem Zeitraum wurde nichts verkauft.</p>'}
      </section>
      <section class="tafel"><header><h2>Gefragt und noch da</h2><p>Freie Teile aus offenen Drops mit den meisten Aufrufen ihrer Seite.</p></header>
        ${
          gefragt.length
            ? `<table class="liste"><tbody>${gefragt.map((t) => `<tr class="klickbar" data-akt="teil-auf" data-nummer="${t.nummer}" tabindex="0"><td class="bildzelle">${t.bildKlein ? `<img src="${esc(t.bildKlein)}" alt="" />` : ''}</td><td><b>${esc(t.marke)}</b> ${esc(t.name)}</td><td class="r grau">${mehrzahl(t.aufrufe, 'Aufruf', 'Aufrufe')}</td><td class="r">${euro(t.preis)}</td></tr>`).join('')}</tbody></table>`
            : '<p class="leer">Gerade ist kein Teil frei.</p>'
        }
      </section>
    </div>`;
}
function zeichneDiagramme() {
  const umsatz = document.querySelector<HTMLElement>('#d-umsatz');
  if (!umsatz) return;
  const best = bestellungen().filter(zaehlt);
  const erste = Math.min(d.jetzt - 6 * TAG, ...best.map((b) => b.bezahlt ?? d.jetzt), ...d.besuche.map((x) => new Date(`${x.tag}T12:00`).getTime() / 1000));
  const tage = zeitraum || Math.min(120, Math.ceil((d.jetzt - erste) / TAG) + 1);
  const starts = new Map(sichtbar(d.drops).map((x) => [tagVon(x.start), `Drop ${x.nr}`]));
  const besuche = new Map(d.besuche.map((x) => [x.tag, x.zahl]));
  const reihe: { tag: string; wort: string; kurz: string }[] = [];
  for (let i = tage - 1; i >= 0; i--) {
    const t = new Date((d.jetzt - i * TAG) * 1000);
    reihe.push({ tag: tagVon(d.jetzt - i * TAG), wort: t.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }), kurz: t.toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' }) });
  }
  const jeTag = new Map<string, { summe: number; zahl: number }>();
  best.forEach((b) => {
    const k = tagVon(b.bezahlt ?? b.angelegt);
    const e = jeTag.get(k) ?? { summe: 0, zahl: 0 };
    jeTag.set(k, { summe: e.summe + waren([b]), zahl: e.zahl + 1 });
  });
  const pu: Punkt[] = reihe.map((r) => ({ wort: r.wort, kurz: r.kurz, wert: (jeTag.get(r.tag)?.summe ?? 0) / 100, zusatz: mehrzahl(jeTag.get(r.tag)?.zahl ?? 0, 'Bestellung', 'Bestellungen'), marke: starts.get(r.tag) }));
  saeulen(umsatz, pu, { titel: 'Warenumsatz je Tag', format: (n) => euro(Math.round(n * 100)), achsFormat: (n) => `${n.toLocaleString('de-DE')} €`, hoehe: 190, leer: 'In diesem Zeitraum gibt es noch keinen Umsatz. Die erste bezahlte Bestellung erscheint hier sofort.' });
  const pb: Punkt[] = reihe.map((r) => ({ wort: r.wort, kurz: r.kurz, wert: besuche.get(r.tag) ?? 0, marke: starts.get(r.tag) }));
  saeulen(document.querySelector<HTMLElement>('#d-besuche')!, pb, { titel: 'Besuche je Tag', format: (n) => mehrzahl(n, 'Besuch', 'Besuche'), achsFormat: (n) => n.toLocaleString('de-DE'), hoehe: 190, leer: 'Noch keine Besuche gezählt.' });
}

/* ---------- Bestellungen ---------- */
function ansichtBestellungen() {
  const alle = bestellungen();
  const gruppen: Record<BestFilter, api.Bestellung[]> = {
    versand: alle.filter((b) => b.status === 'bezahlt' || b.status === 'klaerung'),
    unterwegs: alle.filter((b) => b.status === 'versendet'),
    zugestellt: alle.filter((b) => b.status === 'zugestellt'),
    rueckgabe: alle.filter((b) => b.status === 'rueckgabe' || b.status === 'erstattet'),
    alle: alle,
    storniert: alle.filter((b) => b.status === 'storniert'),
  };
  const liste = gruppen[bestFilter];
  const leer: Record<BestFilter, string> = {
    versand: 'Nichts zu versenden. Neue bezahlte Bestellungen erscheinen hier von selbst.',
    unterwegs: 'Nichts unterwegs. Sobald du eine Bestellung als versendet markierst, steht sie hier.',
    zugestellt: 'Noch nichts zugestellt.',
    rueckgabe: 'Keine Rückgabe angemeldet. Kunden melden sie in ihrem Konto an, innerhalb von 14 Tagen.',
    alle: 'Noch keine Bestellung. Die erste kommt, sobald jemand im Laden bezahlt.',
    storniert: 'Keine stornierte Bestellung.',
  };
  const packen = gruppen.versand.filter((b) => b.status === 'bezahlt');
  return `
    ${kopf('Bestellungen', `<button class="knopf" data-akt="drucke" ${packen.length ? '' : 'disabled'}>Packliste drucken${packen.length ? ` (${packen.length})` : ''}</button>`)}
    <div class="werkzeile">${reiter(
      'best-filter',
      [
        ['versand', 'Zu versenden', gruppen.versand.length],
        ['unterwegs', 'Unterwegs', gruppen.unterwegs.length],
        ['zugestellt', 'Zugestellt', gruppen.zugestellt.length],
        ['rueckgabe', 'Rückgaben', gruppen.rueckgabe.length],
        ['alle', 'Alle', gruppen.alle.length],
        ['storniert', 'Storniert', gruppen.storniert.length],
      ] as const,
      bestFilter,
      'Filter',
    )}</div>
    <section class="tafel ohne">
    ${
      liste.length
        ? `<table class="liste dicht"><thead><tr><th>Nummer</th><th class="m-weg">Bezahlt</th><th>Kunde</th><th class="m-weg">Teile</th><th class="r">Summe</th><th>Stand</th></tr></thead><tbody>${liste
            .slice(0, gezeigt.best ?? JE_SEITE)
            .map((b) => {
              const auf = offeneBestellung === b.nr;
              return `<tr class="klickbar ${auf ? 'auf' : ''}" data-akt="best-auf" data-nr="${b.nr}" tabindex="0" aria-expanded="${auf}">
              <td><b>${b.nr}</b>${b.demo ? ' <span class="grau">Demo</span>' : b.test ? ' <span class="grau">Test</span>' : ''}</td>
              <td class="m-weg">${b.bezahlt ? zeit(b.bezahlt) : '–'}</td>
              <td>${esc(b.name)} <span class="grau">${NAMEN[b.stufe]}</span></td>
              <td class="m-weg kurz">${b.posten.map((p) => `${esc(p.marke)} ${esc(p.name)}`).join(', ')}</td>
              <td class="r">${euro(b.summe)}</td>
              <td>${marke(...STAND[b.status])}</td>
            </tr>${auf ? `<tr class="detail"><td colspan="6">${bestellDetail(b)}</td></tr>` : ''}`;
            })
            .join('')}</tbody></table>${mehrKnopf('best', liste.length)}`
        : `<p class="leer gross">${leer[bestFilter]}</p>`
    }</section>
    <section class="druck" aria-hidden="true"><h1>Packliste, ${datum(d.jetzt)}</h1>${packen
      .map((b) => `<article><h2>${b.nr}</h2><p>${esc(b.name)}<br />${esc(b.strasse)}<br />${esc(b.plz)} ${esc(b.ort)}<br />${b.land === 'DE' ? 'Deutschland' : esc(b.land)}</p><ul>${b.posten.map((p) => `<li>☐ ${esc(p.marke)} ${esc(p.name)} (Drop ${p.drop})</li>`).join('')}</ul></article>`)
      .join('')}</section>`;
}
function bestellDetail(b: api.Bestellung) {
  const land = b.land === 'DE' ? 'Deutschland' : b.land;
  const adresse = `${b.name}\n${b.strasse}\n${b.plz} ${b.ort}\n${land}`;
  const weg: [string, number | null][] = [
    ['Bezahlt', b.bezahlt],
    ['Verschickt', b.versendet],
    ['Zugestellt', b.zugestellt],
  ];
  if (b.rueckgabe) weg.push(['Rückgabe angemeldet', b.rueckgabe]);
  if (b.erstattet) weg.push(['Erstattet', b.erstattet]);
  const sendung = `<label class="feld"><span>Sendungsnummer (DHL)</span><input id="sendung-${b.nr}" value="${esc(b.sendung)}" autocomplete="off" /></label>`;
  const zurueck = `<label class="haken"><input type="checkbox" id="zurueck-${b.nr}" checked /> Teile zurück in den Laden stellen</label>`;
  const weiter: Record<api.Bestellung['status'], string> = {
    offen: '<p>Wartet auf die Zahlung. Ohne Zahlung verfällt die Bestellung nach der Frist von selbst.</p>',
    bezahlt: `${sendung}<button class="knopf" data-akt="versendet" data-nr="${b.nr}">Als versendet markieren</button><p class="hilfe">Der Kunde bekommt eine Mail mit der Sendungsnummer.</p>`,
    versendet: `${sendung}<div class="knopfreihe"><button class="knopf" data-akt="zugestellt" data-nr="${b.nr}">Als zugestellt markieren</button><button class="knopf zweit" data-akt="sendung" data-nr="${b.nr}">Nummer speichern</button></div><p class="hilfe">Ab der Zustellung laufen die 14 Tage für die Rückgabe.</p>`,
    zugestellt: `<p>Zugestellt am ${b.zugestellt ? zeit(b.zugestellt) : '–'}. Rückgabe möglich bis ${b.zugestellt ? datum(b.zugestellt + 14 * TAG) : '–'}.</p>`,
    rueckgabe: `<p><b>Rückgabe angemeldet</b> am ${b.rueckgabe ? zeit(b.rueckgabe) : '–'}.${b.rueckgabeGrund ? ` Grund: „${esc(b.rueckgabeGrund)}“` : ''}</p><p class="hilfe">Etikett an ${esc(b.mail)} schicken. Ist das Teil da und stimmt, hier erstatten; das Geld selbst zahlst du beim Zahlungsanbieter zurück.</p>${zurueck}<button class="knopf" data-akt="erstattet" data-nr="${b.nr}">Teil ist da: erstatten</button>`,
    erstattet: `<p>Erstattet am ${b.erstattet ? zeit(b.erstattet) : '–'}. Der Kauf zählt nicht mehr für den Rang.</p>`,
    storniert: '<p>Storniert. Der Kauf zählt nicht für den Rang.</p>',
    klaerung: '<p>Das Geld kam nach der Frist, und mindestens ein Teil war schon anders vergeben. Bitte den Betrag erstatten und dann stornieren.</p>',
  };
  const stornierbar = ['bezahlt', 'klaerung', 'offen'].includes(b.status) && !b.demo;
  return `<div class="detail-raster">
    <div><h3>Lieferadresse</h3><p class="adresse">${esc(adresse).replace(/\n/g, '<br />')}</p><p class="hilfe">${esc(b.mail)}</p><button class="knopf zweit" data-akt="kopiere" data-text="${esc(adresse)}">Adresse kopieren</button></div>
    <div><h3>Teile</h3><ul class="posten">${b.posten.map((p) => `<li>${p.bild ? `<img src="${esc(p.bild)}" alt="" />` : '<i></i>'}<span><b>${esc(p.marke)}</b> ${esc(p.name)} <span class="grau">Drop ${p.drop}</span></span><span>${euro(p.bezahlt)}</span></li>`).join('')}</ul>
      <dl class="rechnung"><dt>Zwischensumme</dt><dd>${euro(b.zwischensumme)}</dd>${b.rabatt ? `<dt>${NAMEN[b.stufe]}: Nachlass</dt><dd>−${euro(b.rabatt)}</dd>` : ''}<dt>Versand</dt><dd>${b.versand ? euro(b.versand) : 'kostenlos'}</dd><dt><b>Summe</b></dt><dd><b>${euro(b.summe)}</b></dd></dl>
      <p class="hilfe">Zahlung: ${b.zahlung === 'stripe' ? 'Stripe' : 'Testzahlung, kein Geld geflossen'}</p></div>
    <div><h3>Weg der Bestellung</h3><ol class="weg">${weg.map(([wort, wann]) => `<li class="${wann ? 'war' : ''}"><b>${wort}</b><span>${wann ? zeit(wann) : 'offen'}</span></li>`).join('')}</ol>
      ${weiter[b.status]}
      ${stornierbar ? `<div class="storno">${zurueck}<button class="knopf zweit" data-akt="storno" data-nr="${b.nr}">Bestellung stornieren</button><p class="hilfe">Storno nimmt den Kauf aus der Rang-Zählung. Das Geld erstattest du beim Zahlungsanbieter.</p></div>` : ''}
    </div>
  </div>`;
}

/* ---------- Drops ---------- */
const fuerFeld = (s: number) => {
  const t = new Date(s * 1000);
  return `${tagVon(s)}T${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`;
};
function naechsterFreitag(nach: number) {
  const t = new Date(nach * 1000);
  t.setDate(t.getDate() + ((5 - t.getDay() + 7) % 7 || 7));
  t.setHours(18, 0, 0, 0);
  return Math.floor(t.getTime() / 1000);
}
function alarmSatz() {
  const echt = d.alarm.filter((a) => a.bestaetigt && !a.demo).length;
  const demo = sichtbar(d.alarm).filter((a) => a.bestaetigt && a.demo).length;
  return `${mehrzahl(echt, 'bestätigte Adresse', 'bestätigte Adressen')} auf der Liste${demo ? `, dazu ${demo} aus den Demodaten, die keine Mail bekommen` : ''}`;
}
function dropFormular(x: api.Drop | null) {
  const letzter = [...d.drops].sort((a, b) => b.start - a.start)[0];
  const nr = x?.nr ?? (Math.max(0, ...d.drops.map((y) => y.nr)) || 0) + 1;
  const start = x?.start ?? naechsterFreitag(Math.max(d.jetzt, letzter?.start ?? 0));
  return `<form class="zeilenform" data-form="drop" data-id="${x?.id ?? ''}">
    <label class="feld schmal"><span>Nummer</span><input name="nr" type="number" min="1" value="${nr}" required /></label>
    <label class="feld"><span>Start für alle</span><input name="start" type="datetime-local" value="${fuerFeld(start)}" required /></label>
    <label class="feld breit"><span>Vorschau-Zeile auf der Startseite</span><input name="notiz" value="${esc(x?.notiz ?? '')}" placeholder="z. B. Stone Island in Schwarz" /></label>
    <div class="knopfreihe"><button class="knopf" type="submit">${x ? 'Speichern' : 'Drop anlegen'}</button><button type="button" class="knopf zweit" data-akt="drop-zu">Abbrechen</button>${x && !d.teile.some((t) => t.dropId === x.id) ? `<button type="button" class="knopf zweit" data-akt="drop-weg" data-id="${x.id}">Drop löschen</button>` : ''}</div>
    <p class="hilfe">Gold kommt ${d.regeln.frueherStunden} Stunden vor dieser Zeit rein. Die Uhr im Laden zählt auf den nächsten geplanten Drop.</p>
  </form>`;
}
function dropWort(x: api.Drop): [string, Art] {
  if (x.start > d.jetzt) {
    const n = tageBis(x.start);
    const gold = x.start - d.regeln.frueherStunden * 3600 <= d.jetzt;
    return [gold ? 'Offen für Gold' : n <= 0 ? 'Kommt heute' : n === 1 ? 'Kommt morgen' : `Kommt in ${n} Tagen`, 'tun'];
  }
  return laufenderDrop()?.id === x.id ? ['Läuft', 'steht'] : ['Vorbei', 'ruht'];
}
function ansichtDrops() {
  const liste = sichtbar(d.drops);
  return `
    ${kopf('Drops', '<button class="knopf" data-akt="drop-auf" data-id="neu">Neuer Drop</button>')}
    ${offenerDrop === 'neu' ? `<section class="tafel">${dropFormular(null)}</section>` : ''}
    <section class="tafel ohne"><table class="liste dicht"><thead><tr><th>Drop</th><th>Start</th><th>Stand</th><th class="r m-weg">Teile</th><th class="r m-weg">Gehalten</th><th class="r">Verkauft</th><th class="r m-weg">Warenumsatz</th><th></th></tr></thead><tbody>${liste
      .map((x) => {
        const s = dropStand(x);
        const kommt = x.start > d.jetzt;
        const laeuft = laufenderDrop()?.id === x.id;
        return `<tr><td><b>Drop ${x.nr}</b>${x.demo ? ' <span class="grau">Demo</span>' : ''}</td><td>${zeit(x.start)}</td><td>${marke(...dropWort(x))}</td>
          <td class="r m-weg">${s.teile}${s.entwurf ? ` <span class="grau">+ ${s.entwurf} Entwurf</span>` : ''}</td><td class="r m-weg">${kommt && !s.gehalten ? '–' : s.gehalten}</td><td class="r">${kommt ? '–' : `${s.verkauft} (${prozent(s.verkauft, s.teile)})`}</td><td class="r m-weg">${kommt ? '–' : euro(s.umsatz)}</td>
          <td class="aktionen">${x.demo ? '' : `<a class="textknopf" href="#teile" data-akt="teile-von" data-drop="${x.nr}">Teile</a><button class="textknopf" data-akt="drop-auf" data-id="${x.id}">Bearbeiten</button>${kommt || laeuft ? `<button class="textknopf" data-akt="alarm" data-nr="${x.nr}" ${x.alarmGesendet ? 'data-nochmal="1"' : ''}>${x.alarmGesendet ? 'Alarm ist raus' : 'Alarm senden'}</button>` : ''}`}</td></tr>
          ${offenerDrop === x.id ? `<tr class="detail"><td colspan="8">${dropFormular(x)}</td></tr>` : ''}`;
      })
      .join('')}</tbody></table></section>
    <p class="hilfe frei">„Gehalten“ sind Teile, die gerade in einer Tasche liegen, an der Kasse hängen oder reserviert sind. „Alarm senden“ stellt je Adresse eine Mail in den Postausgang: ${alarmSatz()}.</p>`;
}

/* ---------- Teile ---------- */
function ansichtTeile() {
  const s = teilFilter.suche.toLowerCase();
  const HALT = ['tasche', 'kasse', 'reserviert'];
  const passt = (t: api.Teil) => !teilFilter.lage || (teilFilter.lage === 'gehalten' ? HALT.includes(t.lage) : t.lage === teilFilter.lage);
  const liste = sichtbar(d.teile).filter((t) => (!teilFilter.drop || t.drop === teilFilter.drop) && passt(t) && (!s || `${t.marke} ${t.name}`.toLowerCase().includes(s)));
  const zahl = (l: string) => sichtbar(d.teile).filter((t) => (!teilFilter.drop || t.drop === teilFilter.drop) && (!l || t.lage === l)).length;
  const gehalten = HALT.reduce((a, l) => a + zahl(l), 0);
  return `
    ${kopf('Teile', '<a class="knopf" href="#teile/neu">Neues Teil</a>')}
    <div class="werkzeile">${reiter(
      'teil-lage',
      [
        ['', 'Alle', zahl('')],
        ['frei', 'Im Laden', zahl('frei')],
        ['gehalten', 'Gehalten', gehalten],
        ['verkauft', 'Verkauft', zahl('verkauft')],
        ['entwurf', 'Entwurf', zahl('entwurf')],
      ] as const,
      teilFilter.lage as '',
      'Stand',
    )}
      <label class="wahlfeld"><span class="unsichtbar">Drop</span><select data-filter="drop"><option value="0">Alle Drops</option>${sichtbar(d.drops).map((x) => `<option value="${x.nr}" ${teilFilter.drop === x.nr ? 'selected' : ''}>Drop ${x.nr}</option>`).join('')}</select></label>
      <label class="suchfeld"><span class="unsichtbar">Suche</span><input data-filter="suche" type="search" value="${esc(teilFilter.suche)}" placeholder="Marke oder Name" /></label>
    </div>
    <section class="tafel ohne">
    ${
      liste.length
        ? `<table class="liste dicht"><thead><tr><th></th><th>Teil</th><th class="m-weg">Drop</th><th class="m-weg">Größe</th><th class="r">Preis</th><th class="r m-weg">Marge</th><th class="r m-weg">Aufrufe</th><th>Stand</th></tr></thead><tbody>${liste
            .slice(0, gezeigt.teile ?? JE_SEITE)
            .map(
              (t) => `<tr class="klickbar" data-akt="teil-auf" data-nummer="${t.nummer}" tabindex="0">
              <td class="bildzelle">${t.bildKlein ? `<img src="${esc(t.bildKlein)}" alt="" loading="lazy" />` : ''}</td>
              <td><b>${esc(t.marke)}</b> ${esc(t.name)}${t.demo ? ' <span class="grau">Demo</span>' : ''}</td><td class="m-weg">${t.drop}</td><td class="m-weg">${t.groesse === 'ONE' ? 'One Size' : t.groesse}</td>
              <td class="r">${euro(t.preis)}</td><td class="r m-weg">${t.einkauf === null ? '<span class="grau">–</span>' : prozent(t.preis - t.einkauf, t.preis)}</td><td class="r m-weg">${t.aufrufe}</td>
              <td>${marke(...LAGE[t.lage])}${halter(t) ? ` <span class="grau">${halter(t)}</span>` : ''}</td></tr>`,
            )
            .join('')}</tbody></table>${mehrKnopf('teile', liste.length)}`
        : `<p class="leer gross">${sichtbar(d.teile).length ? 'Kein Teil passt zu diesem Filter.' : 'Noch kein Teil angelegt. Mit „Neues Teil“ kommt das erste in den Drop.'}</p>`
    }</section>`;
}

/* ---------- Kunden ---------- */
function kundenDetail(k: api.Kunde) {
  const best = d.bestellungen.filter((b) => b.kunde === k.id).sort((a, b) => (b.bezahlt ?? b.angelegt) - (a.bezahlt ?? a.angelegt));
  const res = d.reservierungen.filter((r) => r.kunde === k.id);
  return `<div class="detail-raster">
    <div><h3>Kontakt</h3><p class="adresse">${esc(k.name || 'Ohne Namen')}<br />${esc(k.mail)}</p><p class="hilfe">Kunde seit ${datum(k.angelegt)}</p><button class="knopf zweit" data-akt="kopiere" data-text="${esc(k.mail)}">Adresse kopieren</button></div>
    <div><h3>Bestellungen</h3>${best.length ? `<ul class="posten">${best.map((b) => `<li><span><b>${b.nr}</b> <span class="grau">${datum(b.bezahlt ?? b.angelegt)}</span><br />${b.posten.map((p) => `${esc(p.marke)} ${esc(p.name)}`).join(', ')}</span><span>${euro(b.summe)}<br />${marke(...STAND[b.status])}</span></li>`).join('')}</ul>` : '<p class="hilfe">Noch keine Bestellung.</p>'}</div>
    <div><h3>Rang und Reservierungen</h3><p><b>${NAMEN[k.stufe]}</b> mit ${mehrzahl(k.kaeufe, 'Kauf', 'Käufen')}${k.gutschrift ? `, davon ${k.gutschrift} angerechnet` : ''}.</p>
      ${
        res.length
          ? `<ul class="posten">${res
              .map((r) => {
                const t = d.teile.find((x) => x.id === r.teil);
                const laeuft = r.bis > d.jetzt && r.teilStatus !== 'verkauft' && t;
                return `<li><span>Drop ${r.drop}: ${t ? `${esc(t.marke)} ${esc(t.name)}` : 'aufgehoben'}</span><span>${laeuft ? marke(`bis ${zeit(r.bis)}`, 'tun') : marke(r.teilStatus === 'verkauft' ? 'gekauft' : 'abgelaufen', 'ruht')}</span></li>`;
              })
              .join('')}</ul>`
          : `<p class="hilfe">${k.stufe === 2 ? 'Noch keine Reservierung.' : 'Reservieren gibt es ab Gold.'}</p>`
      }
    </div>
  </div>`;
}
function ansichtKunden() {
  const s = kundenSuche.toLowerCase();
  const liste = sichtbar(d.kunden)
    .filter((k) => !s || `${k.name} ${k.mail}`.toLowerCase().includes(s))
    .sort((a, b) => b.umsatz - a.umsatz || b.kaeufe - a.kaeufe);
  return `
    ${kopf('Kunden', '<button class="knopf" data-akt="kunden-csv">Liste als CSV</button>')}
    <div class="werkzeile"><p class="einleitung">Der Rang ergibt sich aus den bezahlten Bestellungen. Mit „angerechnet“ schreibst du Käufe gut, die vor dem Laden liefen (zum Beispiel über Instagram), damit Stammkunden nicht bei Bronze anfangen.</p>
      <label class="suchfeld"><span class="unsichtbar">Suche</span><input data-filter="kunde" type="search" value="${esc(kundenSuche)}" placeholder="Name oder Adresse" /></label></div>
    <section class="tafel ohne">
    ${
      liste.length
        ? `<table class="liste dicht"><thead><tr><th>Kunde</th><th>Rang</th><th class="r m-weg">Bestellungen</th><th class="m-weg">Angerechnet</th><th class="r">Umsatz</th><th class="m-weg">Letzter Kauf</th></tr></thead><tbody>${liste
            .slice(0, gezeigt.kunden ?? JE_SEITE)
            .map((k) => {
              const auf = offenerKunde === k.id;
              return `<tr class="klickbar ${auf ? 'auf' : ''}" data-akt="kunde-auf" data-id="${k.id}" tabindex="0" aria-expanded="${auf}"><td><b>${esc(k.name || k.mail)}</b> <span class="grau m-weg">${esc(k.mail)}${k.demo ? ' · Demo' : ''}</span></td><td>${NAMEN[k.stufe]} <span class="grau">${mehrzahl(k.kaeufe, 'Kauf', 'Käufe')}</span></td><td class="r m-weg">${k.bestellungen}</td>
              <td class="m-weg">${k.demo ? k.gutschrift : `<span class="zaehler"><button data-akt="gut" data-id="${k.id}" data-n="${Math.max(0, k.gutschrift - 1)}" aria-label="Einen angerechneten Kauf weniger" ${k.gutschrift ? '' : 'disabled'}>−</button><b>${k.gutschrift}</b><button data-akt="gut" data-id="${k.id}" data-n="${k.gutschrift + 1}" aria-label="Einen Kauf anrechnen">+</button></span>`}</td>
              <td class="r">${euro(k.umsatz)}</td><td class="m-weg">${k.letzter ? datum(k.letzter) : '–'}</td></tr>${auf ? `<tr class="detail"><td colspan="6">${kundenDetail(k)}</td></tr>` : ''}`;
            })
            .join('')}</tbody></table>${mehrKnopf('kunden', liste.length)}`
        : `<p class="leer gross">${sichtbar(d.kunden).length ? 'Kein Kunde passt zur Suche.' : 'Noch keine Kunden. Ein Kunde entsteht mit der ersten Bestellung oder der ersten Anmeldung.'}</p>`
    }</section>`;
}

/* ---------- Drop-Alarm und Post ---------- */
const ART: Record<string, string> = { code: 'Anmelde-Code', bestellung: 'Bestellbestätigung', versand: 'Versandmeldung', alarm: 'Alarm bestätigen', drop: 'Drop-Alarm', rueckgabe: 'Rückgabe', owner: 'An dich' };
function ansichtPost() {
  const alarm = sichtbar(d.alarm);
  const fest = alarm.filter((a) => a.bestaetigt);
  const ziel = naechsterDrop() ?? laufenderDrop();
  return `
    ${kopf('Drop-Alarm und Post', ziel ? `<button class="knopf" data-akt="alarm" data-nr="${ziel.nr}" ${ziel.alarmGesendet ? 'data-nochmal="1"' : ''}>${ziel.alarmGesendet ? `Alarm für Drop ${ziel.nr} ist raus` : `Alarm für Drop ${ziel.nr} senden`}</button>` : '')}
    <div class="zweier">
      <section class="tafel"><header><h2>Alarm-Liste</h2><p>Wer vor jedem Drop eine Mail will. ${alarmSatz()}; ${alarm.length - fest.length} warten auf den Klick in der Bestätigungsmail.</p></header>
        ${fest.length ? `<ul class="adressliste" aria-label="Bestätigte Adressen">${fest.map((a) => `<li>${esc(a.mail)}${a.demo ? ' <span class="grau">Demo</span>' : ''}</li>`).join('')}</ul><button class="knopf zweit" data-akt="kopiere" data-text="${esc(fest.filter((a) => !a.demo).map((a) => a.mail).join(', '))}">Echte Adressen kopieren</button>` : '<p class="leer">Noch niemand auf der Liste. Die Anmeldung steht auf der Startseite unter der Drop-Uhr.</p>'}
      </section>
      <section class="tafel"><header><h2>Postausgang</h2><p>${d.konfig.mailAn ? 'Mails gehen über Resend raus.' : 'Es ist noch kein Mail-Dienst angeschlossen. Mails werden hier gesammelt, aber nicht verschickt.'}</p></header>
        ${
          d.post.length
            ? `<ul class="post">${d.post
                .slice(0, gezeigt.post ?? JE_SEITE)
                .map(
                  (p, i) => `<li><button data-akt="post-auf" data-i="${i}" aria-expanded="${offenePost === i}"><span><b>${esc(p.betreff)}</b><small>${ART[p.art] ?? p.art} an ${esc(p.an)} · ${zeit(p.angelegt)}</small></span>${marke(p.gesendet ? 'Gesendet' : p.fehler ? 'Fehler' : 'Liegt bereit', p.gesendet ? 'steht' : p.fehler ? 'tun' : 'ruht')}</button>${offenePost === i ? `<pre>${esc(p.text)}${p.fehler ? `\n\nFehler: ${esc(p.fehler)}` : ''}</pre>` : ''}</li>`,
                )
                .join('')}</ul>${mehrKnopf('post', d.post.length)}`
            : '<p class="leer">Noch keine Mail. Codes, Bestätigungen und Versandmeldungen erscheinen hier.</p>'
        }
      </section>
    </div>`;
}

/* ---------- Einstellungen ---------- */
function ansichtEinstellungen() {
  const r = d.regeln;
  const zahl = (name: keyof api.Regeln, wort: string, hilfe: string, geld = false) =>
    `<label class="feld" data-feld="${name}"><span>${wort}</span><input name="${name}" ${geld ? 'inputmode="decimal"' : 'type="number" min="0"'} value="${geld ? (r[name] / 100).toFixed(2).replace('.', ',').replace(',00', '') : r[name]}" /><em>${hilfe}</em></label>`;
  const tests = d.bestellungen.filter((b) => b.test && !b.demo).length;
  const an = (ja: boolean, wortJa: string, wortNein: string, neinArt: Art = 'tun') => marke(ja ? wortJa : wortNein, ja ? 'steht' : neinArt);
  return `
    ${kopf('Einstellungen', '<button class="knopf" type="submit" form="regeln-form">Regeln speichern</button>')}
    <form class="tafel" data-form="regeln" id="regeln-form">
      <header><h2>Ränge und Regeln</h2><p>Gilt sofort für jeden Besucher und jeden Drop. Die Startseite erklärt die Ränge mit diesen Zahlen.</p></header>
      <div class="raster3">
        ${zahl('silberAb', 'Silber ab … Käufen', 'Eine bezahlte Bestellung ist ein Kauf.')}
        ${zahl('goldAb', 'Gold ab … Käufen', 'Muss über Silber liegen.')}
        ${zahl('rabatt', 'Nachlass in %', 'Für Silber und Gold, auf alles.')}
        ${zahl('frueherStunden', 'Gold: Stunden früher im Drop', '24 = Donnerstag 18 Uhr bei Start am Freitag.')}
        ${zahl('reservStunden', 'Gold: Reservierung in Stunden', 'Eine pro Drop, die Frist läuft ab der ersten.')}
        ${zahl('tascheMinuten', 'Sperre in der Tasche, Minuten', 'So lange gehört ein Teil dem, der es einlegt.')}
        ${zahl('versand', 'Versand Deutschland in €', 'Unter der Freigrenze.', true)}
        ${zahl('freiAb', 'Kostenlos ab … €', 'Warenwert nach Nachlass.', true)}
        ${zahl('versandEu', 'Versand EU in €', 'Pauschal, ohne Freigrenze.', true)}
      </div>
    </form>
    <section class="tafel"><header><h2>Anschlüsse</h2><p>Was der Laden nach außen kann. Die Zugangsschlüssel stehen in der Einstellungsdatei auf dem Server (<span class="wert">server/.env</span>), nie hier.</p></header>
      <table class="liste"><tbody>
        <tr><td><b>Zahlung</b></td><td>${an(d.konfig.zahlung === 'stripe', 'Stripe ist aktiv', 'Testmodus')}</td><td class="grau">${d.konfig.zahlung === 'stripe' ? 'Kunden zahlen über Stripe Checkout.' : 'Die Kasse bucht eine Testzahlung, es fließt kein Geld. Für echte Zahlungen die beiden Stripe-Schlüssel eintragen (<span class="wert">STRIPE_SECRET_KEY</span>, <span class="wert">STRIPE_WEBHOOK_SECRET</span>).'}</td></tr>
        <tr><td><b>Mails</b></td><td>${an(d.konfig.mailAn, 'Resend ist aktiv', 'Nur Postausgang')}</td><td class="grau">${d.konfig.mailAn ? 'Codes, Bestätigungen und Alarme gehen raus.' : 'Mails werden gesammelt, aber nicht verschickt. Dafür den Resend-Schlüssel und die Absenderadresse eintragen (<span class="wert">RESEND_API_KEY</span>, <span class="wert">MAIL_VON</span>).'}</td></tr>
        <tr><td><b>Meldung an dich</b></td><td>${an(d.konfig.ownerMail, 'An', 'Aus', 'ruht')}</td><td class="grau">${d.konfig.ownerMail ? 'Jede neue Bestellung und jede Rückgabe kommt als Mail.' : 'Mit deiner Adresse unter <span class="wert">OWNER_MAIL</span> bekommst du bei jeder Bestellung und jeder Rückgabe eine Mail.'}</td></tr>
        <tr><td><b>Entwurf</b></td><td>${marke(d.konfig.entwurf ? 'An' : 'Aus', d.konfig.entwurf ? 'tun' : 'steht')}</td><td class="grau">${d.konfig.entwurf ? 'Anmelde-Codes werden auf der Seite angezeigt und Ränge lassen sich vorführen. Vor dem Verkaufsstart ausschalten (<span class="wert">ENTWURF=0</span>).' : 'Der Laden läuft im echten Betrieb.'}</td></tr>
      </tbody></table>
    </section>
    <section class="tafel"><header><h2>Daten aufräumen</h2><p>Testbestellungen stammen aus der Testzahlung. Beim Entfernen gehen ihre Teile zurück in den Laden. Beide Knöpfe fragen einmal nach.</p></header>
      <div class="knopfreihe">
        <button class="knopf zweit" data-akt="test-weg" ${tests ? '' : 'disabled'}>${tests ? `${mehrzahl(tests, 'Testbestellung', 'Testbestellungen')} entfernen` : 'Keine Testbestellungen'}</button>
        ${d.konfig.demo ? '<button class="knopf zweit" data-akt="demo-weg">Demodaten entfernen</button>' : ''}
      </div>
    </section>`;
}

/* ---------- Zeichnen ---------- */
function zeichne() {
  const s = seite();
  if (s === 'teile' && unterseite()) {
    const nummer = Number(unterseite());
    app.innerHTML = geruest('<div id="editor-ziel"></div>');
    const echte = d.drops.filter((x) => !x.demo);
    zeichneEditor(document.querySelector<HTMLElement>('#editor-ziel')!, {
      teil: d.teile.find((t) => t.nummer === nummer) ?? null,
      drops: echte.length ? echte : d.drops,
      kategorien: [...new Set(['Jacken', 'Westen', 'Taschen', ...d.teile.filter((t) => !t.demo).map((t) => t.kat)])],
      vorgabeDrop: teilFilter.drop || (naechsterDrop() ?? laufenderDrop())?.nr || 0,
      sage,
      zurueck: () => (location.hash = '#teile'),
      fertig: async (text) => {
        await lade(false);
        location.hash = '#teile';
        sage(text);
      },
    });
    return;
  }
  const inhalt = { uebersicht, bestellungen: ansichtBestellungen, drops: ansichtDrops, teile: ansichtTeile, kunden: ansichtKunden, post: ansichtPost, einstellungen: ansichtEinstellungen }[s] ?? uebersicht;
  const fokus = document.activeElement instanceof HTMLInputElement && document.activeElement.dataset.filter ? document.activeElement.dataset.filter : null;
  app.innerHTML = geruest(inhalt());
  document.title = `${SEITEN.find(([k]) => k === s)?.[1] ?? 'Übersicht'} – TVM Owner`;
  if (s === 'uebersicht') zeichneDiagramme();
  if (fokus) {
    const feld = document.querySelector<HTMLInputElement>(`[data-filter="${fokus}"]`);
    feld?.focus();
    feld?.setSelectionRange(feld.value.length, feld.value.length);
  }
}
async function lade(neuZeichnen = true) {
  d = await api.holeAlles();
  if (neuZeichnen) zeichne();
}

function zeichneAnmeldung(fehler = '') {
  document.title = 'Anmelden – TVM Owner';
  app.innerHTML = `<div class="anmeldung"><form id="anmelden">
    <div class="zeichen"><img src="/logo/tvm-breit-s.webp" alt="The Vintage Market" width="1000" height="292" /></div>
    <h1>Owner-Bereich</h1>
    <label class="feld"><span>Passwort</span><input name="passwort" type="password" autocomplete="current-password" required autofocus /></label>
    <p class="fehlertext" role="alert">${esc(fehler)}</p>
    <button class="knopf" type="submit">Anmelden</button>
    <a class="textknopf" href="/">Zurück zum Laden</a>
  </form></div>`;
}

/* ---------- Ereignisse ---------- */
app.addEventListener('submit', async (e) => {
  const form = e.target as HTMLFormElement;
  if (form.id === 'editor') return; // gehört dem Editor
  e.preventDefault();
  const f = new FormData(form);
  if (form.id === 'anmelden') {
    try {
      await api.anmelden(String(f.get('passwort')));
      await lade();
    } catch (err) {
      zeichneAnmeldung(err instanceof api.Fehler ? err.text : 'Anmelden hat nicht geklappt.');
    }
    return;
  }
  if (form.dataset.form === 'drop') {
    const start = Math.floor(new Date(String(f.get('start'))).getTime() / 1000);
    const ok = await tue(() => api.speichereDrop({ id: form.dataset.id ? Number(form.dataset.id) : undefined, nr: Number(f.get('nr')), titel: '', start, notiz: String(f.get('notiz')) }), 'Drop gespeichert.');
    if (ok) {
      offenerDrop = null;
      zeichne();
    }
  }
  if (form.dataset.form === 'regeln') {
    const cent = (n: string) => Math.round(Number(String(f.get(n)).replace(/\./g, '').replace(',', '.')) * 100);
    const zahl = (n: string) => Number(f.get(n));
    await tue(
      () => api.speichereRegeln({ silberAb: zahl('silberAb'), goldAb: zahl('goldAb'), rabatt: zahl('rabatt'), frueherStunden: zahl('frueherStunden'), reservStunden: zahl('reservStunden'), tascheMinuten: zahl('tascheMinuten'), versand: cent('versand'), freiAb: cent('freiAb'), versandEu: cent('versandEu') }),
      'Regeln gespeichert. Sie gelten ab sofort.',
    );
  }
});

app.addEventListener('click', async (e) => {
  const k = (e.target as HTMLElement).closest<HTMLElement>('[data-akt]');
  if (!k || (e.target as HTMLElement).closest('.detail') !== k.closest('.detail')) return;
  const akt = k.dataset.akt!;
  const wert = (id: string) => document.querySelector<HTMLInputElement>(`#${CSS.escape(id)}`);
  // Zweiter Klick als Bestätigung für alles, was sich nicht zurücknehmen lässt
  const sicher = (frage: string) => {
    if (k.dataset.sicher === '1') return true;
    k.dataset.sicher = '1';
    k.dataset.alt = k.textContent ?? '';
    k.textContent = frage;
    setTimeout(() => {
      if (!k.isConnected) return;
      delete k.dataset.sicher;
      k.textContent = k.dataset.alt ?? '';
    }, 5000);
    return false;
  };
  const best = (aktion: 'versendet' | 'zugestellt' | 'erstattet' | 'storniert' | 'sendung', text: string) =>
    tue(() => api.aendereBestellung({ nr: k.dataset.nr!, aktion, sendung: wert(`sendung-${k.dataset.nr}`)?.value ?? '', zurueck: wert(`zurueck-${k.dataset.nr}`)?.checked ?? true }), text);
  switch (akt) {
    case 'abmelden':
      await api.abmelden().catch(() => {});
      zeichneAnmeldung();
      break;
    case 'zeitraum':
      zeitraum = Number(k.dataset.f);
      localStorage.setItem('tvm-o-zeitraum', String(zeitraum));
      zeichne();
      break;
    case 'demo-schalter':
      mitDemo = !mitDemo;
      localStorage.setItem('tvm-o-demo', mitDemo ? '1' : '0');
      zeichne();
      break;
    case 'demo-weg':
      if (sicher('Wirklich entfernen? Noch einmal drücken')) await tue(api.entferneDemo, 'Demodaten entfernt.');
      break;
    case 'test-weg':
      if (sicher('Wirklich entfernen? Noch einmal drücken')) await tue(api.entferneTest, 'Testbestellungen entfernt, die Teile sind wieder im Laden.');
      break;
    case 'mehr':
      gezeigt[k.dataset.liste!] = (gezeigt[k.dataset.liste!] ?? JE_SEITE) + JE_SEITE;
      zeichne();
      break;
    case 'best-filter':
      bestFilter = k.dataset.f as BestFilter;
      offeneBestellung = null;
      gezeigt.best = JE_SEITE;
      if (seite() === 'bestellungen') zeichne();
      break;
    case 'best-auf':
      offeneBestellung = offeneBestellung === k.dataset.nr ? null : k.dataset.nr!;
      zeichne();
      break;
    case 'versendet':
      await best('versendet', 'Als versendet markiert. Die Mail an den Kunden liegt im Postausgang.');
      break;
    case 'zugestellt':
      await best('zugestellt', 'Als zugestellt markiert.');
      break;
    case 'sendung':
      await best('sendung', 'Sendungsnummer gespeichert.');
      break;
    case 'erstattet':
      if (sicher('Wirklich erstatten? Noch einmal drücken')) await best('erstattet', 'Erstattet. Der Kauf zählt nicht mehr für den Rang.');
      break;
    case 'storno':
      if (sicher('Wirklich stornieren? Noch einmal drücken')) await best('storniert', 'Bestellung storniert.');
      break;
    case 'drucke':
      window.print();
      break;
    case 'kopiere':
      await navigator.clipboard.writeText(k.dataset.text ?? '').then(
        () => sage('Kopiert.'),
        () => sage('Kopieren hat nicht geklappt.', true),
      );
      break;
    case 'drop-auf':
      offenerDrop = k.dataset.id === 'neu' ? 'neu' : offenerDrop === Number(k.dataset.id) ? null : Number(k.dataset.id);
      zeichne();
      break;
    case 'drop-zu':
      offenerDrop = null;
      zeichne();
      break;
    case 'drop-weg':
      if (sicher('Wirklich löschen? Noch einmal drücken')) {
        offenerDrop = null;
        await tue(() => api.entferneDrop(Number(k.dataset.id)), 'Drop gelöscht.');
      }
      break;
    case 'teile-von':
      teilFilter = { drop: Number(k.dataset.drop), lage: '', suche: '' };
      break;
    case 'teil-lage':
      teilFilter.lage = k.dataset.f === 'gehalten' ? 'gehalten' : (k.dataset.f ?? '');
      gezeigt.teile = JE_SEITE;
      zeichne();
      break;
    case 'alarm':
      if (sicher(k.dataset.nochmal ? 'Noch einmal an alle senden? Drücken' : 'An alle senden? Noch einmal drücken')) {
        try {
          const a = await api.sendeAlarm(Number(k.dataset.nr), Boolean(k.dataset.nochmal));
          await lade();
          sage(`${mehrzahl(a.mails, 'Mail', 'Mails')} im Postausgang.`);
        } catch (err) {
          sage(err instanceof api.Fehler ? err.text : 'Das hat nicht geklappt.', true);
        }
      }
      break;
    case 'teil-auf':
      location.hash = `#teile/${k.dataset.nummer}`;
      break;
    case 'kunde-auf':
      offenerKunde = offenerKunde === Number(k.dataset.id) ? null : Number(k.dataset.id);
      zeichne();
      break;
    case 'kunden-csv': {
      const zeilen = [['Name', 'Adresse', 'Rang', 'Käufe', 'Bestellungen', 'Umsatz in Euro', 'Letzter Kauf'], ...sichtbar(d.kunden).map((x) => [x.name, x.mail, NAMEN[x.stufe], x.kaeufe, x.bestellungen, (x.umsatz / 100).toFixed(2).replace('.', ','), x.letzter ? tagVon(x.letzter) : ''])];
      const text = zeilen.map((z) => z.map((f) => `"${String(f).replace(/"/g, '""')}"`).join(';')).join('\r\n');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' }));
      a.download = `tvm-kunden-${tagVon(d.jetzt)}.csv`;
      a.click();
      URL.revokeObjectURL(a.href);
      break;
    }
    case 'gut':
      e.stopPropagation();
      await tue(() => api.aendereKunde(Number(k.dataset.id), Number(k.dataset.n)));
      break;
    case 'post-auf':
      offenePost = offenePost === Number(k.dataset.i) ? null : Number(k.dataset.i);
      zeichne();
      break;
  }
});
// Zeilen lassen sich auch mit Enter öffnen
app.addEventListener('keydown', (e) => {
  const zeile = e.target as HTMLElement;
  if (e.key === 'Enter' && zeile.matches('tr.klickbar')) zeile.click();
});
app.addEventListener('input', (e) => {
  const f = e.target as HTMLInputElement;
  if (!f.dataset.filter) return;
  if (f.dataset.filter === 'drop') teilFilter.drop = Number(f.value);
  if (f.dataset.filter === 'suche') teilFilter.suche = f.value;
  if (f.dataset.filter === 'kunde') kundenSuche = f.value;
  zeichne();
});
addEventListener('hashchange', () => d && zeichne());
let breiteAlt = innerWidth;
addEventListener('resize', () => {
  if (Math.abs(innerWidth - breiteAlt) < 40 || !d) return;
  breiteAlt = innerWidth;
  if (seite() === 'uebersicht') zeichneDiagramme();
});
// Stand frisch halten, solange nichts offen ist, in das gerade getippt wird
setInterval(() => {
  if (!d || document.visibilityState !== 'visible' || unterseite() || offenerDrop !== null || offeneBestellung || offenerKunde !== null || seite() === 'einstellungen') return;
  lade().catch(() => {});
}, 30_000);

lade().catch((e) => (e instanceof api.Fehler && e.status === 401 ? zeichneAnmeldung() : (app.innerHTML = '<div class="anmeldung"><p>Der Server ist gerade nicht erreichbar. Lade die Seite gleich noch einmal.</p></div>')));
