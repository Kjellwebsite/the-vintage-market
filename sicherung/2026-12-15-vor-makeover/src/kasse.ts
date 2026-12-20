// Kasse: Adresse, Zusammenfassung mit Rang-Nachlass und Versand, danach die Zahlung (Stripe oder, im Entwurf, Testzahlung).
import { ApiFehler, aufAenderung, bestelle, brichAb, GEKAUFT, hole, holeBestellung, jetzt, laden, meldeAb, zahleTest, type Bestellung } from './api';
import { anmeldeForm } from './anmelden';
import { $, esc, euro, melde, NAMEN, par, starteRahmen, stueckzeile, versuche } from './rahmen';

const haupt = $('#inhalt');
const ADRESSE = 'tvm-adresse';

// Mit Cent, sobald der Nachlass Cent bringt: wie die Rechnung darunter
const postenListe = (zeilen: { bild: string; marke: string; name: string; groesse: string; preis: number; bezahlt: number }[], re = euro) =>
  `<ul class="zettel-liste">${zeilen
    .map((p) => `<li><span class="bildchen">${p.bild ? `<img src="${p.bild}" alt="" />` : ''}</span><div><b>${esc(p.marke)}</b><span>${esc(p.name)}</span><span>${stueckzeile(p.groesse)}</span></div><span class="p">${re(p.bezahlt)}${p.bezahlt < p.preis ? ` <s>${re(p.preis)}</s>` : ''}</span></li>`)
    .join('')}</ul>`;

/** Ein Feld mit dem Etikett im Feld: Es rutscht nach oben, sobald etwas drinsteht. */
const feld = (name: string, wort: string, wert: string, mehr = '') =>
  `<div class="feld im" data-feld="${name}"><input id="k-${name}" name="${name}" placeholder=" " value="${wert}" ${mehr} /><label for="k-${name}">${wort}</label></div>`;

/* ---------- Schritt 2 im Entwurf: Testzahlung ---------- */
function zeichneZahlung(b: Bestellung) {
  document.title = `Zahlung ${b.nr} – The Vintage Market`;
  const bis = `${new Date(b.frist * 1000).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr`;
  haupt.innerHTML = `<h1>Testzahlung</h1>
    <div class="k-raster zahlung">
      <div class="k-zahlen">
        <p class="hinweisband">Entwurf: Es ist noch kein Zahlungsanbieter angeschlossen. Hier fließt kein Geld.</p>
        <p class="text">Bestellung <b>${b.nr}</b> über <b>${euro(b.summe)}</b> wartet auf die Zahlung. Mit „Zahlung bestätigen“ wird sie so gebucht, als wäre bezahlt: Die Teile sind verkauft, der Kauf zählt für den Rang, die Bestätigung landet im Postausgang.</p>
        <div class="knoepfe"><button class="knopf" id="zahlen">Zahlung bestätigen</button><button class="zeilenknopf" id="zurueck">Abbrechen und zurück zur Tasche</button></div>
      </div>
      <aside class="zettel flaeche" aria-label="Deine Bestellung">
        <h2>Deine Bestellung</h2>
        ${postenListe(b.posten)}
        <div class="rechnung">
          <div><span>${b.rabatt ? 'Listenpreis' : 'Zwischensumme'}</span><b>${euro(b.zwischensumme)}</b></div>
          ${b.rabatt ? `<div><span>${NAMEN[b.stufe]}: ${laden().regeln.rabatt} % auf alles</span><b>−${euro(b.rabatt)}</b></div>` : ''}
          <div><span>Versand mit DHL</span><b>${b.versand ? euro(b.versand) : 'kostenlos'}</b></div>
          <div class="summe"><span>Summe</span><b>${euro(b.summe)}</b></div>
        </div>
        <p class="z-frist">Seit der Bestellung fest für dich gebunden, bis <b>${bis}</b>. Ohne Zahlung gehen die Teile danach zurück in den Drop.</p>
      </aside>
    </div>`;
  $('#zahlen').addEventListener('click', async (e) => {
    (e.currentTarget as HTMLElement).classList.add('laedt');
    if (await versuche(() => zahleTest(b.nr, b.k))) location.href = `/danke/?nr=${b.nr}&k=${b.k}`;
    else (e.currentTarget as HTMLElement | null)?.classList.remove('laedt');
  });
  $('#zurueck').addEventListener('click', async () => {
    if (await versuche(() => brichAb(b.nr))) location.href = '/kasse/';
  });
}

/* ---------- Schritt 1: Adresse und Zusammenfassung ---------- */
function zeichneKasse(hinweis = '') {
  const l = laden();
  const kaufbar = l.tasche.filter((t) => t.lage === 'tasche' || t.lage === 'frei');
  if (!kaufbar.length) {
    haupt.innerHTML = `<div class="leer-seite"><h1>Deine Tasche ist leer</h1><p class="text">${hinweis || 'Leg ein Teil in die Tasche, dann geht es hier weiter. Jedes gibt es einmal.'}</p><a class="knopf" href="/#drop">Zum Drop</a></div>`;
    return;
  }
  let gemerkt: Record<string, string> = {};
  try {
    gemerkt = JSON.parse(sessionStorage.getItem(ADRESSE) || '{}');
  } catch {
    gemerkt = {};
  }
  const w = (f: string) => esc(gemerkt[f] ?? '');
  const an = l.ich.angemeldet;
  // Aus dem Konto ist nur der ganze Name bekannt: am ersten Leerzeichen teilen
  const [vor, ...nach] = (l.ich.name || '').split(' ');
  haupt.innerHTML = `<h1>Kasse</h1>
    <p class="hinweisband" id="k-hinweis" ${hinweis ? '' : 'hidden'}>${esc(hinweis)}</p>
    <div class="k-raster">
      <form class="k-form" id="k-form" novalidate>
        <fieldset>
          <legend>Kontakt</legend>
          ${feld('mail', 'E-Mail-Adresse', an ? esc(l.ich.mail!) : w('mail'), `type="email" inputmode="email" autocomplete="email" ${an ? 'readonly' : ''}`)}
          <div class="k-konto" id="k-konto"></div>
          <div id="k-anmelden" hidden></div>
        </fieldset>
        <fieldset>
          <legend>Lieferadresse</legend>
          <div class="felder">
            <div class="zeile zwei" data-feld="name">
              ${feld('vorname', 'Vorname', w('vorname') || esc(vor ?? ''), 'autocomplete="given-name"')}
              ${feld('nachname', 'Nachname', w('nachname') || esc(nach.join(' ')), 'autocomplete="family-name"')}
            </div>
            <div class="zeile">${feld('strasse', 'Straße und Hausnummer', w('strasse'), 'autocomplete="street-address"')}</div>
            <div class="zeile drei">
              ${feld('plz', 'PLZ', w('plz'), 'inputmode="numeric" autocomplete="postal-code"')}
              ${feld('ort', 'Ort', w('ort'), 'autocomplete="address-level2"')}
              <div class="feld im" data-feld="land"><select id="k-land" name="land" autocomplete="country">${l.laender.map(([k, n]) => `<option value="${k}" ${(gemerkt.land ?? 'DE') === k ? 'selected' : ''}>${n}</option>`).join('')}</select><label for="k-land">Land</label></div>
            </div>
          </div>
        </fieldset>
        <div class="k-abschluss">
          ${l.zahlung === 'stripe' ? '<p class="k-zahlarten"><span>Karte</span><span>Apple Pay</span><span>Google Pay</span></p>' : '<p class="hinweisband">Entwurf: Es ist noch kein Zahlungsanbieter angeschlossen. Im nächsten Schritt bestätigst du eine Testzahlung, es fließt kein Geld.</p>'}
          <button class="knopf voll" type="submit" id="k-senden">Zahlungspflichtig bestellen</button>
          <p class="klein-text">${l.zahlung === 'stripe' ? 'Du zahlst im nächsten Schritt sicher über Stripe. ' : ''}Der Kauf zählt für deinen Rang. 14 Tage Rückgabe ab Zustellung, original oder Geld zurück.</p>
        </div>
      </form>
      <aside class="zettel flaeche" aria-label="Deine Bestellung">
        <details class="z-klappe" id="z-klappe" open>
          <summary><h2>Deine Bestellung</h2><span class="z-auf" aria-hidden="true"></span><b id="z-kurz"></b></summary>
          <div id="z-liste"></div>
          <div class="rechnung" id="z-rechnung"></div>
        </details>
        <p class="z-frist" id="z-frist"></p>
      </aside>
    </div>`;
  // Am Handy ist die Bestellung zugeklappt: oben steht nur die Summe, das Formular beginnt sofort
  if (matchMedia('(max-width: 900px)').matches) $<HTMLDetailsElement>('#z-klappe').open = false;

  const form = $<HTMLFormElement>('#k-form');
  const land = $<HTMLSelectElement>('#k-land');

  function zeigeKonto() {
    const { ich, regeln: r } = laden();
    const k = $('#k-konto');
    if (ich.angemeldet) {
      const noch = ich.stufe === 0 ? r.silberAb - ich.kaeufe : r.goldAb - ich.kaeufe;
      const weiter = ich.stufe === 2 ? `${r.frueherStunden} Stunden früher im Drop, eine Reservierung pro Drop` : `nach diesem Kauf noch ${Math.max(0, noch - 1)} bis ${NAMEN[ich.stufe + 1]}`;
      k.innerHTML = `<span>Angemeldet. Dein Rang: <b>${NAMEN[ich.stufe]}</b>${ich.rabatt ? `, ${ich.rabatt} % sind abgezogen` : ''}; ${weiter}.</span><button class="zeilenknopf" type="button" id="k-ab">Abmelden</button>`;
      $('#k-ab').addEventListener('click', async () => {
        if (await versuche(meldeAb)) zeichneKasse();
      });
    } else {
      k.innerHTML = `<span>Der Kauf zählt auch ohne Anmeldung für diese Adresse. Angemeldet gilt dein Rang sofort: ab ${r.silberAb} Käufen ${r.rabatt} % auf alles, ab ${r.goldAb} Gold.</span><button class="zeilenknopf" type="button" id="k-an" aria-expanded="false">Anmelden</button>`;
      $('#k-an').addEventListener('click', () => {
        const ziel = $('#k-anmelden');
        ziel.hidden = !ziel.hidden;
        $('#k-an').setAttribute('aria-expanded', String(!ziel.hidden));
        // Nach der Anmeldung steht der Rang in der Zeile unter der Adresse; ein zweiter Hinweis wäre doppelt
        if (!ziel.hidden) anmeldeForm(ziel, { mail: $<HTMLInputElement>('#k-mail').value, fertig: () => zeichneKasse() });
      });
    }
  }

  function zeigeZettel() {
    const { tasche, regeln: r, ich } = laden();
    const teile = tasche.filter((t) => t.lage === 'tasche' || t.lage === 'frei');
    if (!teile.length) return zeichneKasse('Die Teile in deiner Tasche sind nicht mehr zu haben.');
    $('#z-liste').innerHTML = postenListe(teile.map((t) => ({ bild: t.bildKlein, marke: t.marke, name: t.name, groesse: t.groesse, preis: t.preis, bezahlt: t.meinPreis })));
    const voll = teile.reduce((a, t) => a + t.preis, 0);
    const waren = teile.reduce((a, t) => a + t.meinPreis, 0);
    const versand = land.value === 'DE' ? (waren >= r.freiAb ? 0 : r.versand) : r.versandEu;
    // Wie eine Rechnung: jede Zeile mit deinem Preis, darunter Listenpreis (ohne Nachlass Zwischensumme), Abzug, Summe
    const re = euro;
    $('#z-rechnung').innerHTML = `<div><span>${voll > waren ? 'Listenpreis' : 'Zwischensumme'}</span><b>${re(voll)}</b></div>
      ${voll > waren ? `<div><span>${NAMEN[ich.stufe]}: ${ich.rabatt} % auf alles</span><b>−${re(voll - waren)}</b></div>` : ''}
      <div><span>Versand mit DHL</span><b>${versand ? re(versand) : 'kostenlos'}</b></div>
      <div class="summe"><span>Summe</span><b>${re(waren + versand)}</b></div>`;
    $('#z-kurz').textContent = euro(waren + versand);
    zeigeFrist();
  }
  function zeigeFrist() {
    const el = document.querySelector('#z-frist');
    if (!el) return;
    const fristen = laden()
      .tasche.filter((t) => t.lage === 'tasche' && t.bis)
      .map((t) => t.bis!);
    const s = fristen.length ? Math.round(Math.min(...fristen) - jetzt() / 1000) : 0;
    const danach = `Mit „Zahlungspflichtig bestellen“ halten wir sie weitere ${laden().regeln.kasseMinuten} Minuten für die Zahlung fest.`;
    el.textContent = s > 0 ? `In deiner Tasche gesperrt: noch ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} Minuten. ${danach}` : `Die Sperre der Tasche ist abgelaufen. Solange niemand schneller ist, kannst du trotzdem bestellen. ${danach}`;
  }
  land.addEventListener('change', zeigeZettel);

  // Fehler stehen unter der ganzen Zeile, damit kein Nachbarfeld verrutscht und nichts in einem schmalen Feld umbricht
  function zeigeFehler(name: string, text: string) {
    const ziel = form.querySelector<HTMLElement>(`[data-feld="${name}"]`);
    if (!ziel) return false;
    const zeile = ziel.closest<HTMLElement>('.zeile') ?? ziel;
    ziel.classList.add('falsch');
    zeile.insertAdjacentHTML(zeile === ziel && !ziel.classList.contains('zeile') ? 'afterend' : 'beforeend', `<p class="fehlertext" id="fehler-${name}">${esc(text)}</p>`);
    const eingaben = [...ziel.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input, select')];
    const erste = eingaben.find((e) => !e.value.trim()) ?? eingaben[0];
    erste?.setAttribute('aria-describedby', `fehler-${name}`);
    erste?.focus();
    return true;
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const daten = Object.fromEntries(new FormData(form).entries()) as Record<string, string>;
    try {
      sessionStorage.setItem(ADRESSE, JSON.stringify(daten));
    } catch {
      /* ohne Speicher muss die Adresse bei einem Abbruch neu getippt werden */
    }
    form.querySelectorAll('.falsch').forEach((f) => f.classList.remove('falsch'));
    form.querySelectorAll('.fehlertext').forEach((f) => f.remove());
    form.querySelectorAll('[aria-describedby]').forEach((f) => f.removeAttribute('aria-describedby'));
    const knopf = $('#k-senden');
    knopf.classList.add('laedt');
    try {
      const b = await bestelle({ ...daten, name: `${daten.vorname ?? ''} ${daten.nachname ?? ''}`.trim() });
      location.href = b.weiter;
    } catch (err) {
      knopf.classList.remove('laedt');
      const f = err instanceof ApiFehler ? err : new ApiFehler('Das hat gerade nicht geklappt.', 0);
      if (typeof f.mehr.feld !== 'string' || !zeigeFehler(f.mehr.feld, f.text)) {
        melde(f.text, true);
        if (f.status === 409) await hole().catch(() => {});
      }
    }
  });

  zeigeKonto();
  zeigeZettel();
  neuZeichnen = zeigeZettel;
  fristTakt = zeigeFrist;
}

let neuZeichnen = () => {};
let fristTakt = () => {};
setInterval(() => fristTakt(), 1000);

hole()
  .then(async (l) => {
    starteRahmen({ start: false });
    const zahlen = par.get('zahlen');
    const k = par.get('k');
    if (zahlen && k) {
      // Testzahlung: nur solange die Bestellung offen ist
      try {
        const b = await holeBestellung(zahlen, k);
        if (b.status === 'offen') return zeichneZahlung(b);
        if (GEKAUFT.includes(b.status)) return void (location.href = `/danke/?nr=${b.nr}&k=${b.k}`);
      } catch {
        /* unbekannte Bestellung: normale Kasse zeigen */
      }
      history.replaceState(null, '', '/kasse/');
    }
    let hinweis = '';
    if (l.offen) {
      // Zurück von der Bezahlseite ohne Zahlung: Bestellung zurücknehmen, Teile liegen wieder in der Tasche
      if (await versuche(() => brichAb(l.offen!.nr))) hinweis = 'Die Zahlung wurde nicht abgeschlossen. Deine Teile liegen wieder in der Tasche.';
      history.replaceState(null, '', '/kasse/');
    }
    zeichneKasse(hinweis);
    aufAenderung(() => neuZeichnen());
  })
  .catch(() => {
    haupt.innerHTML = `<div class="leer-seite"><h1>Der Laden ist gerade nicht erreichbar</h1><p class="text">Lade die Seite gleich noch einmal.</p></div>`;
  });
