// Was jede Ladenseite teilt: Band, Kopf, Menü, Tasche, Rang-Marken, Meldungen.
import { ApiFehler, aufAenderung, ausTasche, hole, inTasche, jetzt, laden, type Laden, type Teil } from './api';
import { lies as liesMass, urteil } from './passform';

export const $ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<T>(s)!;
export const $$ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll<T>(s)];
export const par = new URLSearchParams(location.search);
export const ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches || par.has('ruhe');
document.documentElement.classList.toggle('ruhe', ruhig);

export const NAMEN = ['Bronze', 'Silber', 'Gold'] as const;
export const euro = (cent: number) => `${(cent / 100).toLocaleString('de-DE', cent % 100 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : {})}\u00a0€`;
/** Für Rechnungen mit Nachlass: immer mit Cent, damit die Ziffern untereinander stehen. */
export const esc = (s: string) => s.replace(/[&<>"']/g, (z) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[z]!);
export const groesse = (g: string, mitGr = true) => (g === 'ONE' ? 'One Size' : mitGr ? `Gr. ${g}` : g);
export const uhrzeit = (sek: number) => new Date(sek * 1000).toLocaleString('de-DE', { weekday: 'long', hour: '2-digit', minute: '2-digit' }).replace(' um ', ', ') + ' Uhr';
/** Tag und Uhrzeit ausgeschrieben: „Freitag, 11. Dezember, 18 Uhr“. */
export const wann = (sek: number) => {
  const d = new Date(sek * 1000);
  return `${d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}, ${d.toLocaleTimeString('de-DE', { hour: 'numeric', minute: '2-digit' }).replace(':00', '')} Uhr`;
};
/** Die Zeile unter einem Teil in Tasche, Kasse, Danke und Konto. */
export const stueckzeile = (g: string) => `${groesse(g)}, Einzelstück`;
export const datum = (sek: number) => new Date(sek * 1000).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' });

/** Eine Reihe von bis zu vier Teilen: Teil-Seite („Mehr aus dem Laden“) und Danke („Noch im Drop“). */
export function teileReihe(l: Laden, teile: Teil[], titel: string, id: string, link = '') {
  if (!teile.length) return '';
  return `<section class="t-mehr" aria-labelledby="${id}"><div class="kopfzeile"><h2 id="${id}">${titel}</h2>${link}</div><div class="raster">${teile
    .map(
      (x) => `<article class="stueck" data-id="${x.id}">
          <a class="kachel" href="/teil/${x.id}" aria-label="${esc(x.marke)} ${esc(x.name)} ansehen"><span class="gr">${groesse(x.groesse, false)}</span><div class="teil" style="--ar:${x.b && x.h ? (x.b / x.h).toFixed(4) : '0.75'}">${bild(x, '(max-width: 900px) 40vw, 22vw')}</div></a>
          <div class="info"><b>${esc(x.marke)}</b><a class="name" href="/teil/${x.id}">${esc(x.name).replace(/ (\S{1,5})$/, '\u00a0$1') /* ein kurzes letztes Wort („Navy“, „Jacke“) steht nie allein */}</a><span class="preis">${euro(x.meinPreis)}${l.ich.rabatt ? `<s>${euro(x.preis)}</s>` : ''}</span></div>
        </article>`,
    )
    .join('')}</div></section>`;
}

/** Freisteller mit kleiner Fassung fürs Handy: der Browser wählt nach Breite. */
export function bild(t: Pick<Teil, 'bild' | 'bildKlein' | 'b' | 'h' | 'bildtext' | 'marke' | 'name'>, sizes: string, sofort = false) {
  if (!t.bild) return `<span class="ohnebild" aria-hidden="true">${esc(t.marke)}</span>`;
  // Kleinbild: 832 px an der langen Kante bei hochskalierten Bildern (seit 10.12.), sonst 520 px
  const kante = Math.max(t.b, t.h) > 1000 ? 832 : 520;
  const klein = t.bildKlein && t.b ? Math.round((kante * t.b) / Math.max(t.b, t.h)) : 0;
  const wahl = klein && klein < t.b ? ` srcset="${t.bildKlein} ${klein}w, ${t.bild} ${t.b}w" sizes="${sizes}"` : '';
  const mass = t.b ? ` width="${t.b}" height="${t.h}"` : '';
  return `<img src="${t.bild}"${wahl}${mass} alt="${esc(t.bildtext || `${t.marke} ${t.name}`)}" ${sofort ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" />`;
}

/** Die drei Metallringe mit Füllstand nach Käufen (wie in der Rang-Szene, nur still). */
export function ringe(kaeufe: number, r: { silberAb: number; goldAb: number }) {
  const stand = [1, Math.min(1, kaeufe / r.silberAb), Math.min(1, Math.max(0, (kaeufe - r.silberAb) / (r.goldAb - r.silberAb)))];
  const reife = ['gold', 'silber', 'bronze'].map((m, i) => `<div class="reif ${m}${stand[2 - i] < 0.004 ? ' leer' : ''}" style="--p:${stand[2 - i].toFixed(3)}"><div class="spur"></div><div class="metall"></div></div>`);
  return `<div class="ringe" aria-hidden="true">${reife.join('')}<div class="ring-mitte"><b>${kaeufe}</b><span>${kaeufe === 1 ? 'Kauf' : 'Käufe'}</span></div></div>`;
}

/* ---------- Meldung: kurze Rückmeldung unten im Bild ---------- */
let meldungAus = 0;
export function melde(text: string, fehler = false) {
  const el = $('#meldung');
  el.textContent = text;
  el.classList.toggle('fehler', fehler);
  el.classList.add('da');
  clearTimeout(meldungAus);
  meldungAus = window.setTimeout(() => el.classList.remove('da'), fehler ? 6000 : 3200);
}
/** Führt einen Aufruf aus und zeigt den Fehlertext des Ladens, falls er scheitert. */
export async function versuche(tat: () => Promise<unknown>): Promise<boolean> {
  try {
    await tat();
    return true;
  } catch (e) {
    melde(e instanceof ApiFehler ? e.text : 'Das hat gerade nicht geklappt.', true);
    // Nach einem Konflikt (Teil weg, Sperre abgelaufen) den Stand neu holen
    if (e instanceof ApiFehler && e.status === 409) hole().catch(() => {});
    return false;
  }
}

/** Band oben: harte Fakten aus dem Stand des Ladens. */
export function bandZeilen(l: Laden): string[] {
  const d = l.drop;
  const r = l.regeln;
  return [
    d ? `Drop ${d.nr} läuft: noch <b>${d.rest}</b> von ${d.gesamt} Teilen` : 'Der nächste Drop ist in Arbeit',
    'Jedes Teil gibt es einmal',
    'Neuer Drop jeden Freitag um 18 Uhr',
    'Versand in 48 Stunden',
    `Ab ${euro(r.freiAb)} kostenlos in DE`,
    'Original oder Geld zurück',
    '14 Tage Rückgabe',
  ];
}

export interface Rahmen {
  oeffneTasche: (auf: boolean) => void;
  schliesseMenue: () => void;
}

/** Startet Kopf, Menü und Tasche. `sperre` hält auf der Startseite das weiche Scrollen an, solange etwas offen ist. */
export function starteRahmen(opt: { start: boolean; sperre?: (an: boolean) => void }): Rahmen {
  const kopf = $('#kopf');
  const menue = $('#menue');
  const menueKnopf = $('#menue-auf');
  const tasche = $('#tasche');
  const schleier = $('#schleier');
  const sperre = opt.sperre ?? (() => {});

  /* Kopf-Logo (seit 15.12.): dreht sich als 3D-Körper, sobald die Seite geladen ist */
  import('./kopflogo').then((m) => m.starteKopflogo());

  /* Kopf: auf der Startseite erst nach dem Titel weiß, sonst immer */
  const beimScrollen = () => kopf.classList.toggle('fest', !opt.start || scrollY > 30 || menue.classList.contains('da'));
  addEventListener('scroll', beimScrollen, { passive: true });
  beimScrollen();

  /* Menü */
  function schliesseMenue() {
    if (!menue.classList.contains('da')) return;
    menue.classList.remove('da');
    document.documentElement.classList.remove('gesperrt');
    menue.setAttribute('aria-hidden', 'true');
    menue.inert = true;
    menueKnopf.setAttribute('aria-expanded', 'false');
    beimScrollen();
    if (!tasche.classList.contains('da')) sperre(false);
  }
  menueKnopf.addEventListener('click', () => {
    if (menue.classList.contains('da')) return schliesseMenue();
    menue.classList.add('da');
    kopf.classList.add('fest'); // über dem weißen Menü steht der Kopf schwarz
    document.documentElement.classList.add('gesperrt');
    menue.setAttribute('aria-hidden', 'false');
    menue.inert = false;
    menueKnopf.setAttribute('aria-expanded', 'true');
    sperre(true);
  });
  menue.addEventListener('click', (e) => (e.target as HTMLElement).closest('a') && schliesseMenue());

  /* Band */
  const band = $('#band');
  let bandText = '';
  function zeigeBand() {
    const text = bandZeilen(laden())
      .map((b) => `<span>${b}</span>`)
      .join('');
    if (text === bandText) return;
    bandText = text;
    band.innerHTML = text + text + text + text;
  }

  /* Rang an Kopf, Menü und allen Marken mit data-rang */
  function zeigeRang() {
    const { ich } = laden();
    const s = ich.stufe;
    // Rangmarke im Kopf und Rang-Zeile im Menü sind seit 15.12. abends weg; wo eine Seite sie noch hat, wird sie gefüllt
    const marke = document.querySelector<HTMLElement>('#kopf-rang');
    if (marke) {
      marke.dataset.stufe = String(s);
      marke.querySelector('span')!.textContent = NAMEN[s];
    }
    const menue = document.querySelector('#menue-rang');
    if (menue) menue.textContent = `Dein Rang: ${NAMEN[s]}`;
    $$('[data-rang]').forEach((el) => {
      el.dataset.stufe = String(s);
      const name = el.querySelector('[data-rangname]');
      if (name) name.textContent = NAMEN[s];
    });
    const konto = $('#kopf-konto');
    konto.classList.toggle('an', ich.angemeldet);
    konto.setAttribute('aria-label', ich.angemeldet ? `Konto von ${ich.mail}` : 'Anmelden');
  }

  /* Tasche */
  /** Was dieser Kauf für den Rang heißt: Überschrift und Satz. Eine Bestellung zählt als ein Kauf. */
  function rangSatz(l: Laden): { h: string; p: string } {
    const { ich, regeln: r } = l;
    const n = ich.kaeufe + 1;
    const gold = `${r.frueherStunden}\u00a0Stunden früher im Drop und eine Reservierung pro\u00a0Drop`;
    // Was am Preis abgezogen ist, steht unten an der Summe; hier steht, was der Kauf am Rang bewegt
    if (ich.stufe >= 2) return { h: `Gold, ${n}. Kauf`, p: `Du bist ${r.frueherStunden}\u00a0Stunden früher im Drop und hast eine Reservierung pro\u00a0Drop.` };
    if (ich.stufe === 1)
      return n >= r.goldAb
        ? { h: 'Damit bist du Gold', p: `Ab dann <b>${gold}</b>.` }
        : { h: `Das wird dein ${n}. Kauf`, p: `Danach noch ${r.goldAb - n}\u00a0${r.goldAb - n === 1 ? 'Kauf' : 'Käufe'} bis Gold: dann <b>${gold}</b>.` };
    return n >= r.silberAb
      ? { h: 'Damit bist du Silber', p: `Ab dem nächsten Kauf <b>${r.rabatt}\u00a0%\u00a0auf\u00a0alles</b>, in jedem Drop.` }
      : { h: `Das wird dein ${n}. Kauf`, p: `Danach noch ${r.silberAb - n}\u00a0${r.silberAb - n === 1 ? 'Kauf' : 'Käufe'} bis Silber: dann <b>${r.rabatt}\u00a0%\u00a0auf\u00a0alles</b>, in\u00a0jedem\u00a0Drop.` };
  }
  const restZeit = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  function zeichneTasche() {
    const l = laden();
    const teile = l.tasche;
    const kaufbar = teile.filter((t) => t.lage === 'tasche' || t.lage === 'frei');
    const voll = kaufbar.reduce((a, t) => a + t.preis, 0);
    const summe = kaufbar.reduce((a, t) => a + t.meinPreis, 0);
    $('#tasche-zahl').textContent = String(teile.length);
    const leiste = document.querySelector('#leiste-tasche');
    if (leiste) leiste.textContent = teile.length ? `${teile.length} · ${euro(summe)}` : 'Leer';
    $('#tasche-kopfzahl').textContent = teile.length ? String(teile.length) : ''; // leer: nur „Tasche“
    // Bringt der Nachlass Cent, steht die ganze Rechnung mit Cent: Die Ziffern stehen dann untereinander
    const re = euro; // ein Betrag steht überall gleich: „749 €“, „674,10 €“
    $('#tasche-summe').textContent = re(summe);
    const d = l.drop;
    // Jedes Teil mit seiner eigenen Sperre: ein Balken, der abläuft, und die Restzeit
    $('#tasche-liste').innerHTML = teile.length
      ? teile
          .map((t) => {
            const fort = t.lage !== 'tasche' && t.lage !== 'frei';
            const sperre = fort
              ? '<span class="ta-uhr">Nicht mehr zu haben</span>'
              : t.lage === 'frei' || !t.bis
                ? '<span class="ta-uhr">Sperre abgelaufen, noch frei</span>'
                : `<span class="ta-uhr" data-bis="${t.bis}">Gesperrt bis ${new Date(t.bis * 1000).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr, noch&nbsp;<b></b>&nbsp;Min.</span>`;
            return `<li class="ta-teil${fort ? ' fort' : ''}"><a class="bildchen" href="/teil/${t.id}" tabindex="-1">${t.bildKlein ? `<img src="${t.bildKlein}" alt="" />` : ''}</a><div class="ta-text"><div class="ta-kopf"><b>${esc(t.marke)}</b><span class="p">${re(t.meinPreis)}${t.meinPreis < t.preis ? ` <s>${re(t.preis)}</s>` : ''}</span></div><span>${esc(t.name)}</span><span>${stueckzeile(t.groesse)}</span></div><div class="ta-sperre">${sperre}<button class="weg" data-weg="${t.id}">Entfernen</button></div><div class="ta-lauf" aria-hidden="true"><i${t.lage === 'tasche' && t.bis ? ` data-bis="${t.bis}"` : ' style="--rest:0"'}></i></div></li>`;
          })
          .join('')
      : `<li class="tasche-leer"><b>Noch leer.</b><span>${d ? `Drop ${d.nr} läuft. ` : ''}In der Tasche bleibt ein Teil ${l.regeln.tascheMinuten}\u00a0Minuten für dich\u00a0gesperrt.</span></li>`;
    // Rang: was dieser Kauf zählt
    const rang = $('#tasche-rang');
    rang.hidden = !kaufbar.length;
    if (kaufbar.length) {
      const { h, p } = rangSatz(l);
      const n = Math.min(l.ich.kaeufe + 1, l.regeln.goldAb);
      // Dass der Kauf auch ohne Konto zählt, steht an der Kasse; hier bleibt die Karte niedriger als die Zeile eines Teils
      rang.innerHTML = `${ringe(n, l.regeln)}<div><h3>${h}</h3><p>${p}</p></div>`;
    }
    // Noch im Drop: freie Teile, die nicht in der Tasche liegen. Die Zahl sagt „weitere“, sobald etwas in der Tasche liegt,
    // und zeigt die Lade nicht alle, führt ein Link zu allen.
    const noch = l.teile.filter((t) => t.lage === 'frei' && !teile.some((x) => x.id === t.id));
    const zahl = teile.length ? 3 : 6;
    const mass = liesMass();
    const nochEl = $('#tasche-noch');
    nochEl.hidden = !noch.length;
    // keine eigene Zahl: Die steht im Band oben, zwei Zählweisen würden sich widersprechen
    const rechts = noch.length > zahl ? '<a class="link ta-alle" href="/#drop">Zum Drop</a>' : '';
    nochEl.innerHTML = `<h3 id="tasche-noch-h">Noch im Drop ${rechts}</h3><ul class="ta-kacheln">${noch
      .slice(0, zahl)
      .map((t) => {
        const u = urteil(t, mass);
        return `<li><div class="ta-bild"><a class="ta-kachel" href="/teil/${t.id}">${t.bildKlein ? `<img src="${t.bildKlein}" alt="" loading="lazy" />` : ''}</a><button class="plus" data-dazu="${t.id}" aria-label="${esc(`${t.marke} ${t.name}`)} in die Tasche"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg></button></div><b>${esc(t.marke)}</b><span>${euro(t.meinPreis)}${t.meinPreis < t.preis ? ` <s>${euro(t.preis)}</s>` : ''}</span><span>${groesse(t.groesse)}</span>${u ? `<span class="ta-passt ${u.klasse}">${esc(u.text)}</span>` : ''}</li>`;
      })
      .join('')}</ul>`;
    // Unten: Versand, Nachlass, Summe
    const fuss = $('#tasche-fuss');
    fuss.hidden = !teile.length;
    const frei = l.regeln.freiAb;
    const fehlt = Math.max(0, frei - summe);
    $('#frei-text').textContent = fehlt ? `Versand mit DHL, noch ${euro(fehlt)} bis kostenlos` : 'Versand mit DHL';
    $('#versand-preis').textContent = fehlt ? euro(l.regeln.versand) : 'kostenlos';
    $('#frei-balken').style.width = `${Math.min(100, (summe / Math.max(1, frei)) * 100)}%`;
    // Wie eine Rechnung: Jede Zeile zeigt deinen Preis (Listenpreis durchgestrichen); mit Nachlass beginnt die Rechnung
    // beim Listenpreis, zieht den Nachlass ab und endet bei der Summe deiner Preise
    const nachlass = $('#tasche-rabatt');
    const mitNachlass = Boolean(l.ich.rabatt) && kaufbar.length > 0 && voll > summe;
    nachlass.hidden = !mitNachlass;
    $('#tasche-zwischen').hidden = !kaufbar.length; // wie an Kasse und Danke: immer, auch ohne Nachlass
    $('#tasche-zwischen').innerHTML = `<span>${mitNachlass ? 'Listenpreis' : 'Zwischensumme'}</span><b>${re(voll)}</b>`;
    nachlass.innerHTML = `<span>${NAMEN[l.ich.stufe]}: ${l.ich.rabatt} % auf alles</span><b>−${re(voll - summe)}</b>`;
    $<HTMLButtonElement>('#kasse').disabled = !kaufbar.length;
    // Die Sperre steht an jedem Teil; unten steht nur etwas, wenn sie abgelaufen ist
    const hinweis = $('#tasche-hinweis');
    const abgelaufen = kaufbar.length > 0 && !kaufbar.some((t) => t.lage === 'tasche');
    hinweis.hidden = !abgelaufen;
    hinweis.textContent = abgelaufen ? 'Die Sperre ist abgelaufen. Solange niemand schneller ist, kannst du trotzdem zur Kasse.' : '';
    zeigeSperre();
  }
  // Restzeit je Teil, jede Sekunde; unter zwei Minuten wird es knapp
  let nachgeholt = 0;
  function zeigeSperre() {
    const l = laden();
    const ganz = l.regeln.tascheMinuten * 60;
    const nun = jetzt() / 1000;
    let abgelaufen = false;
    $$('#tasche-liste [data-bis]').forEach((el) => {
      const s = Math.max(0, Math.round(Number(el.dataset.bis) - nun));
      if (s <= 0) abgelaufen = true;
      if (el.tagName === 'I') el.style.setProperty('--rest', String(Math.min(1, s / ganz)));
      else {
        el.querySelector('b')!.textContent = restZeit(s);
        el.closest('li')!.classList.toggle('knapp', s < 120);
      }
    });
    if (abgelaufen && Date.now() - nachgeholt > 5000) {
      nachgeholt = Date.now();
      hole().catch(() => {});
    }
  }
  setInterval(zeigeSperre, 1000);

  function oeffneTasche(auf: boolean) {
    if (auf === tasche.classList.contains('da')) return;
    tasche.classList.toggle('da', auf);
    tasche.setAttribute('aria-hidden', String(!auf));
    tasche.inert = !auf;
    document.documentElement.classList.toggle('gesperrt', auf);
    if (auf) {
      schleier.hidden = false;
      requestAnimationFrame(() => schleier.classList.add('da'));
      sperre(true);
      $('#tasche-zu').focus({ preventScroll: true });
    } else {
      schleier.classList.remove('da');
      setTimeout(() => (schleier.hidden = true), 350);
      sperre(false);
    }
  }

  // Knöpfe „In die Tasche“ überall auf der Seite folgen dem Stand des Teils
  function zeigeKnoepfe() {
    const l = laden();
    $$<HTMLButtonElement>('[data-dazu]').forEach((b) => {
      const t = l.teile.find((x) => x.id === b.dataset.dazu);
      const lage = t?.lage ?? 'verkauft';
      b.disabled = lage !== 'frei';
      if (b.classList.contains('plus')) return; // die kleinen Knöpfe in der Tasche tragen ein Zeichen statt Text
      b.textContent = { frei: 'In die Tasche', tasche: 'In der Tasche', fremd: 'Gerade vergeben', reserviert: 'Reserviert', verkauft: 'Verkauft' }[lage];
    });
  }

  document.addEventListener('click', async (e) => {
    const z = e.target as HTMLElement;
    const dazu = z.closest<HTMLButtonElement>('[data-dazu]');
    if (dazu && !dazu.disabled) {
      dazu.disabled = true;
      if (await versuche(() => inTasche(dazu.dataset.dazu!))) {
        const k = $('#tasche-auf');
        k.classList.remove('ruck');
        void k.offsetWidth;
        k.classList.add('ruck');
        setTimeout(() => oeffneTasche(true), 260);
      } else zeigeKnoepfe();
    }
    const weg = z.closest<HTMLElement>('[data-weg]');
    if (weg) versuche(() => ausTasche(weg.dataset.weg!));
  });
  $('#tasche-auf').addEventListener('click', () => oeffneTasche(true));
  document.querySelector('#leiste-tasche-auf')?.addEventListener('click', () => oeffneTasche(true));
  tasche.addEventListener('click', (e) => (e.target as HTMLElement).closest('.ta-alle') && oeffneTasche(false));
  $('#tasche-zu').addEventListener('click', () => oeffneTasche(false));
  schleier.addEventListener('click', () => oeffneTasche(false));
  $('#kasse').addEventListener('click', () => (location.href = '/kasse/'));
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    oeffneTasche(false);
    schliesseMenue();
  });

  const zeige = () => {
    zeigeBand();
    zeigeRang();
    zeichneTasche();
    queueMicrotask(zeigeKnoepfe); // erst nachdem die Seite ihre Kacheln neu gezeichnet hat
  };
  aufAenderung(zeige);
  zeige();

  // Stand frisch halten, solange die Seite zu sehen ist: Bestand und Sperren ändern sich auch durch andere
  setInterval(() => document.visibilityState === 'visible' && hole().catch(() => {}), 25_000);
  addEventListener('pageshow', (e) => e.persisted && hole().catch(() => {}));

  return { oeffneTasche, schliesseMenue };
}
