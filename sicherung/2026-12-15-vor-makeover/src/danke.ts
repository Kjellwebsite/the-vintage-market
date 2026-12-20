// Nach der Zahlung: der Kauf-Moment. Links das Teil groß, rechts was jetzt passiert: der Weg des Pakets, der gezählte Kauf
// mit den Ringen, die sich füllen, und der nächste Drop. Darunter die Bestellung und die Lieferadresse.
import { GEKAUFT, hole, holeBestellung, laden, type Bestellung } from './api';
import { $, $$, esc, euro, NAMEN, par, ringe, ruhig, starteRahmen, stueckzeile, teileReihe, wann } from './rahmen';

const haupt = $('#inhalt');
const nr = par.get('nr') ?? '';
const k = par.get('k') ?? '';

function rangText(b: Bestellung) {
  const r = b.regeln!;
  const kauf = b.kauf!;
  const n = kauf.nummer;
  // Hat der Laden Käufe angerechnet, steht das dabei: Sonst passt die Zahl nicht zu den Bestellungen im Konto
  const woher = kauf.angerechnet ? ` (${kauf.angerechnet} davon dir gutgeschrieben)` : '';
  if (kauf.stufe > kauf.stufeVorher) {
    const vorteile = kauf.stufe === 1 ? [`${r.rabatt} % auf alles, in jedem Drop`] : [`${r.rabatt} % auf alles, in jedem Drop`, `${r.frueherStunden} Stunden früher im Drop`, '1 Reservierung pro Drop'];
    return { kopf: `Du bist jetzt ${NAMEN[kauf.stufe]}`, text: `Das war Kauf ${n}${woher}. Ab sofort gilt:`, vorteile };
  }
  if (kauf.stufe === 2) return { kopf: `Dein ${n}. Kauf`, text: `Du bist Gold${woher}. Höher geht es nicht.`, vorteile: [] };
  const ziel = kauf.stufe === 0 ? r.silberAb : r.goldAb;
  const fehlt = ziel - n;
  // derselbe Satz wie in der Tasche
  const dann = kauf.stufe === 0 ? `<b>${r.rabatt}\u00a0%\u00a0auf\u00a0alles</b>, in\u00a0jedem\u00a0Drop` : `<b>${r.frueherStunden}\u00a0Stunden früher im Drop und eine Reservierung pro\u00a0Drop</b>`;
  return { kopf: `Dein ${n}. Kauf`, text: `Noch ${fehlt}\u00a0${fehlt === 1 ? 'Kauf' : 'Käufe'} bis ${NAMEN[kauf.stufe + 1]}: dann ${dann}.`, vorteile: [] };
}

/** Der Weg des Pakets ab der Zahlung: raus in 48 Stunden, in Deutschland meist ein bis zwei Werktage später da. */
function weg(b: Bestellung) {
  const kurz = (d: Date) => d.toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });
  const werktag = (d: Date, plus: number) => {
    const z = new Date(d);
    for (let i = 0; i < plus; i++) {
      z.setDate(z.getDate() + 1);
      if (z.getDay() === 0) z.setDate(z.getDate() + 1);
    }
    return z;
  };
  const bezahlt = new Date((b.bezahlt ?? b.angelegt) * 1000);
  const heute = new Date().toDateString() === bezahlt.toDateString();
  const raus = b.versendet ? new Date(b.versendet * 1000) : new Date(bezahlt.getTime() + 48 * 3_600_000);
  if (!b.versendet && raus.getDay() === 0) raus.setDate(raus.getDate() + 1);
  const [a, z] = [werktag(raus, 1), werktag(raus, 2)];
  const da = b.zugestellt ? kurz(new Date(b.zugestellt * 1000)) : a.getMonth() === z.getMonth() ? `${a.getDate()}.–${kurz(z)}` : `${kurz(a)} – ${kurz(z)}`;
  return [
    { b: heute ? 'Heute' : kurz(bezahlt), s: b.test ? 'bestätigt' : 'bezahlt', war: true },
    { b: b.versendet ? kurz(raus) : `Bis ${kurz(raus)}`, s: 'verschickt', war: Boolean(b.versendet) },
    { b: da, s: b.zugestellt ? 'zugestellt' : 'bei dir (DE)', war: Boolean(b.zugestellt) },
  ];
}

function zeichne(b: Bestellung) {
  document.title = `Bestellung ${b.nr} – The Vintage Market`;
  const vorname = b.name.split(' ')[0];
  const l = laden();
  const land = l.laender.find(([c]) => c === b.land)?.[1] ?? b.land;
  if (!GEKAUFT.includes(b.status)) {
    const text =
      b.status === 'offen'
        ? 'Die Zahlung ist noch nicht bestätigt. Diese Seite prüft alle paar Sekunden nach.'
        : b.status === 'klaerung'
          ? 'Deine Zahlung kam nach der Frist und ein Teil war inzwischen vergeben. Wir melden uns bei dir und erstatten den Betrag.'
          : b.status === 'storniert'
            ? 'Diese Bestellung wurde storniert.'
            : b.status === 'erstattet'
              ? 'Diese Bestellung wurde zurückgegeben und erstattet.'
              : 'Diese Bestellung wurde nicht bezahlt. Die Teile sind wieder frei.';
    haupt.innerHTML = `<div class="leer-seite"><h1>${b.status === 'offen' ? 'Zahlung wird geprüft' : `Bestellung ${b.nr}`}</h1><p class="text">${text}</p>${b.status === 'offen' ? '' : '<a class="knopf" href="/#drop">Zum Drop</a>'}</div>`;
    return;
  }
  const rang = b.kauf ? rangText(b) : null;
  const angemeldet = l.ich.angemeldet;
  const eins = b.posten.length === 1;
  const was = eins ? `${esc(b.posten[0].marke)} ${esc(b.posten[0].name)}` : `${b.posten.length} Teile`;
  const stand = b.status === 'versendet' ? 'unterwegs' : b.status === 'zugestellt' ? 'zugestellt' : b.test ? 'Testzahlung bestätigt' : 'bezahlt';
  const n = l.naechster;
  const gold = (b.kauf?.stufe ?? l.ich.stufe) === 2;
  const vorher = b.kauf ? Math.max(0, b.kauf.nummer - 1) : 0;
  const re = euro;
  haupt.innerHTML = `
    <div class="dk">
      <figure class="dk-ware${eins ? '' : ' mehr'}" aria-label="${was}">
        <span class="marker">${eins ? 'Einzelstück · deins' : 'Einzelstücke · deine'}</span>
        ${b.posten.map((p) => `<div class="dk-teil">${p.bildGross || p.bild ? `<img src="${p.bildGross || p.bild}" alt="${esc(`${p.marke} ${p.name}`)}" />` : ''}</div>`).join('')}
      </figure>
      <div class="dk-text">
        <p class="dk-nr"><span>Bestellung ${b.nr}</span><span class="dk-stand">${stand}</span></p>
        <h1>Danke, ${esc(vorname)}.</h1>
        ${
          b.test
            ? `<p class="hinweisband dk-summe">Testzahlung über <b>${euro(b.summe)}</b> für ${b.posten.length}\u00a0${eins ? 'Teil' : 'Teile'}. Es ist kein Geld\u00a0geflossen.</p>`
            : `<p class="dk-summe">Bezahlt: <b>${euro(b.summe)}</b> für ${b.posten.length}\u00a0${eins ? 'Teil' : 'Teile'}.</p>`
        }
        <p class="text">${eins ? `Die ${was} gehört jetzt dir und steht im Drop auf\u00a0verkauft.` : `${was} gehören jetzt dir und stehen im Drop auf\u00a0verkauft.`}${b.sendung && b.status !== 'bezahlt' ? ` Sendungsnummer bei DHL: <b>${esc(b.sendung)}</b>.` : ''}</p>
        <p class="dk-bestaetigung">Bestätigung an <span class="dk-mail">${esc(b.mail)}</span></p>
        <ol class="b-weg dk-weg" aria-label="Weg des Pakets">${weg(b)
          .map((x, i, alle) => `<li class="${x.war ? 'war' : ''}${x.war && alle[i + 1]?.war ? ' bis' : ''}"><b>${x.b}</b><span>${x.s}</span></li>`)
          .join('')}</ol>
        ${
          rang
            ? `<div class="nachtflaeche rangtafel dk-rang" data-stufe="${b.kauf!.stufe}">${ringe(ruhig ? b.kauf!.nummer : vorher, b.regeln!)}<div><p class="gross">${rang.kopf}</p><p>${rang.text}</p>${
                rang.vorteile.length ? `<ul>${rang.vorteile.map((v) => `<li><svg aria-hidden="true"><use href="#i-haken" /></svg>${v}</li>`).join('')}</ul>` : ''
              }${angemeldet ? '' : `<p>Der Kauf zählt für ${esc(b.mail)}. Melde dich mit dieser Adresse an, dann ist dein Rang beim nächsten Kauf eingerechnet.</p><a class="knopf hell" href="/konto/">Anmelden</a>`}</div></div>`
            : ''
        }
        <div class="b-knoepfe dk-knoepfe"><a class="knopf" href="/#drop">Weiter im Drop</a><a class="zeilenknopf" href="/konto/">Zum Konto</a></div>
      </div>
    </div>
    <div class="d-raster dk-unten">
      <section class="flaeche zettel" aria-labelledby="dk-best">
        <h2 id="dk-best">Deine Bestellung <span>${b.posten.length} ${eins ? 'Teil' : 'Teile'}</span></h2>
        <ul class="zettel-liste">${b.posten.map((p) => `<li><span class="bildchen">${p.bild ? `<img src="${p.bild}" alt="" />` : ''}</span><div><b>${esc(p.marke)}</b><span>${esc(p.name)}</span><span>${stueckzeile(p.groesse)}</span></div><span class="p">${re(p.bezahlt)}${p.bezahlt < p.preis ? ` <s>${re(p.preis)}</s>` : ''}</span></li>`).join('')}</ul>
        <div class="rechnung">
          <div><span>${b.rabatt ? 'Listenpreis' : 'Zwischensumme'}</span><b>${re(b.zwischensumme)}</b></div>
          ${b.rabatt ? `<div><span>${NAMEN[b.stufe]}: ${b.regeln?.rabatt ?? l.regeln.rabatt} % auf alles</span><b>−${re(b.rabatt)}</b></div>` : ''}
          <div><span>Versand mit DHL</span><b>${b.versand ? re(b.versand) : 'kostenlos'}</b></div>
          <div class="summe"><span>Summe <small>inkl. MwSt.</small></span><b>${re(b.summe)}</b></div>
          <div><span>Bezahlt mit</span><b>${b.test ? 'Testzahlung' : 'Stripe'}</b></div>
        </div>
      </section>
      <section class="flaeche dk-an-flaeche" aria-labelledby="dk-an">
        <h2 id="dk-an">Geht an</h2>
        <p class="dk-adresse">${esc(b.name)}<br />${esc(b.strasse)}<br />${esc(b.plz)} ${esc(b.ort)}<br />${esc(land)}</p>
        <ul class="dk-info"><li>Sendungsnummer per Mail, sobald es\u00a0unterwegs\u00a0ist.</li><li>14 Tage Rückgabe über dein\u00a0Konto.</li></ul>
        <div class="t-klappen dk-klappen"><details><summary>Ändern oder zurückgeben</summary><p>Lieferung und Rechnung gehen an diese Adresse. Stimmt etwas nicht? Antworte auf die Bestätigungsmail, solange das Paket noch nicht unterwegs ist. Zurückgeben kannst du 14 Tage ab Zustellung: im Konto anmelden, wir schicken das Etikett. Wird erstattet, zählt der Kauf nicht mehr für deinen Rang.</p></details></div>
      </section>
      ${
        n
          ? `<section class="flaeche dk-drop" aria-labelledby="dk-drop">
        <h2 id="dk-drop">Nächster Drop</h2>
        <p class="text"><b>Drop ${n.nr}</b> ${n.notiz ? `bringt ${esc(n.notiz).replace(/ (\S+)$/, '\u00a0$1')}` : `startet ${wann(n.start).replace(/(\d+\.) /, '$1\u00a0').replace(/ Uhr/, '\u00a0Uhr')}`}.${gold ? (n.goldOffen ? ' <b>Für dich als Gold ist er schon offen.</b>' : n.goldAb ? ` <b>Für dich als Gold schon ab ${wann(n.goldAb)}.</b>` : '') : ''}</p>
        <a class="zeilenknopf" href="/#alarm">Per Mail erinnern</a>
        <p class="dk-datum" aria-label="${esc(`Start: ${wann(n.start)}`)}"><span>${new Date(n.start * 1000).toLocaleDateString('de-DE', { weekday: 'short' }).replace('.', '')}</span><b>${new Date(n.start * 1000).getDate()}</b><span>${new Date(n.start * 1000).toLocaleDateString('de-DE', { month: 'short' }).replace('.', '')} · ${new Date(n.start * 1000).getHours()} Uhr</span></p>
      </section>`
          : ''
      }
    </div>
    ${teileReihe(l, l.teile.filter((x) => x.lage !== 'verkauft').slice(0, 4), 'Noch im Drop', 'dk-mehr-h', '<a class="link" href="/#drop">Zum Drop</a>').replace('class="t-mehr"', 'class="t-mehr dk-mehr"')}`;
  if (b.kauf && !ruhig) fuelle(b);
}

/** Die Ringe füllen sich vom Stand vor dem Kauf auf den neuen; die Zahl in der Mitte springt mit. */
function fuelle(b: Bestellung) {
  const r = b.regeln!;
  const n = b.kauf!.nummer;
  const stand = [1, Math.min(1, n / r.silberAb), Math.min(1, Math.max(0, (n - r.silberAb) / (r.goldAb - r.silberAb)))];
  const tafel = $('.dk-rang');
  setTimeout(() => {
    $$('.reif', tafel).forEach((el, i) => {
      el.classList.remove('leer');
      el.style.setProperty('--p', stand[2 - i].toFixed(3));
    });
  }, 450);
  setTimeout(() => {
    const zahl = $('.ring-mitte b', tafel);
    zahl.textContent = String(n);
    zahl.classList.add('pop');
    tafel.classList.add('gezaehlt');
  }, 1500);
}

async function lade(versuch = 0) {
  const b = await holeBestellung(nr, k);
  zeichne(b);
  // Rückmeldung des Zahlungsanbieters kann ein paar Sekunden brauchen
  if (b.status === 'offen' && versuch < 20) setTimeout(() => lade(versuch + 1).catch(() => {}), 2500);
}

hole()
  .then(async () => {
    starteRahmen({ start: false });
    try {
      await lade();
      try {
        sessionStorage.removeItem('tvm-adresse');
      } catch {
        /* nichts zu tun */
      }
    } catch {
      haupt.innerHTML = `<div class="leer-seite"><h1>Diese Bestellung gibt es nicht</h1><p class="text">Der Link stimmt nicht oder ist unvollständig. Deine Bestellungen findest du im Konto.</p><a class="knopf" href="/konto/">Zum Konto</a></div>`;
    }
  })
  .catch(() => {
    haupt.innerHTML = `<div class="leer-seite"><h1>Der Laden ist gerade nicht erreichbar</h1><p class="text">Lade die Seite gleich noch einmal.</p></div>`;
  });
