// Seite eines Teils: links die Fotos randlos (am Handy zum Wischen), rechts schmal alles zum Kauf.
// Preis nach Rang, Tasche, Reservierung (Gold), Maße am Bild und als Liste, Prüfung und Versand zum Aufklappen.
import { aufAenderung, gibFrei, hole, jetzt, laden, reserviere, type Teil } from './api';
import { $, $$, bild, esc, euro, groesse, NAMEN, starteRahmen, teileReihe, uhrzeit, versuche, wann } from './rahmen';
import { PRUEFPUNKTE } from './data';
import { binde, formular, GRENZEN, hat, kurz, lies, MASSE, masseVon, urteil, vergleiche, type MeinMass } from './passform';
import { starteLupe } from './lupe';

const kennung = decodeURIComponent(location.pathname.split('/').filter(Boolean)[1] ?? '');
const haupt = $('#inhalt');
haupt.classList.add('teilseite');
let meinMass: MeinMass = lies();

/** Der Schalter über dem Formular: zu nennt er dein Maß, offen nur „schließen“ (die Werte stehen dann in den Feldern) */
function pfAufText() {
  const el = document.querySelector<HTMLElement>('#pf-auf');
  if (!el) return;
  const offen = document.querySelector<HTMLElement>('#pf-form')?.hidden === false;
  el.textContent = offen ? 'Mein Maß schließen' : hat(meinMass) ? `Mein Maß in cm: ${kurz(meinMass)}\u00a0·\u00a0Ändern` : 'Mein Maß eintragen';
}
/** Abstand eines Etiketts unter seiner Linie in px: 8 px Luft plus das, um was eine schräge Linie an den Ecken eines
 *  Etiketts (halbe Breite rund 75 px) höher oder tiefer liegt als in der Mitte. */
const etikettAbstand = (grad: number) => Math.round(10 + 75 * Math.abs(Math.tan((grad * Math.PI) / 180)));

/** Der Weg eines heute bestellten Teils: raus in 48 Stunden, in Deutschland meist ein bis zwei Werktage später da. Sonntags fährt DHL nicht. */
function wegTage() {
  const werktag = (d: Date, plus: number) => {
    const z = new Date(d);
    for (let i = 0; i < plus; i++) {
      z.setDate(z.getDate() + 1);
      if (z.getDay() === 0) z.setDate(z.getDate() + 1);
    }
    return z;
  };
  const raus = new Date(jetzt() + 48 * 3_600_000);
  if (raus.getDay() === 0) raus.setDate(raus.getDate() + 1);
  const kurz = (d: Date) => d.toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });
  const [a, b] = [werktag(raus, 1), werktag(raus, 2)];
  return { raus: kurz(raus), da: a.getMonth() === b.getMonth() ? `${a.getDate()}.–${kurz(b)}` : `${kurz(a)} – ${kurz(b)}` };
}

function zeichne(t: Teil) {
  const l = laden();
  const r = l.regeln;
  document.title = `${t.marke} ${t.name} – The Vintage Market`;
  const linie = t.mass && t.mass.y !== undefined;
  const marker = t.frueh ? 'Gold: früher Zugang' : t.alt ? `−${Math.round((1 - t.preis / t.alt) * 100)} %` : t.marker;
  const mehr = l.teile.filter((x) => x.id !== t.id && x.lage !== 'verkauft').slice(0, 4);
  const fotos = t.fotos ?? [];
  const weg = wegTage();
  const vergleichbar = Object.keys(masseVon(t)).length > 0;
  const hatMasse = Boolean(t.mass || t.laenge || t.masse?.length);
  haupt.innerHTML = `
    <div class="t-ansicht">
      <div class="t-galerie">
        <div class="t-streifen" id="streifen" ${fotos.length ? 'tabindex="0" role="group" aria-label="Fotos. Am Handy wischen."' : ''}>
          <figure class="t-haupt" id="buehne">
            ${marker ? `<span class="marker${t.frueh || t.alt ? ' farbe' : ''}">${esc(marker)}</span>` : ''}
            <div class="teil" style="--ar:${t.b && t.h ? (t.b / t.h).toFixed(4) : '0.75'}">${bild(t, '(max-width: 900px) 86vw, 42vw', true)}${
              linie ? `<div class="mass" aria-hidden="true"><i class="mb" style="--y:${t.mass!.y}%;--x0:${t.mass!.x0}%;--x1:${t.mass!.x1}%;--w:${t.mass!.w ?? 0}deg;--ab:${etikettAbstand(t.mass!.w ?? 0)}px"><b><span>${esc(t.mass!.wort)}</span> ${t.mass!.cm} cm</b></i>${t.laenge && t.laengeLinie ? `<i class="mv" style="top:${t.laengeLinie.y0}%;bottom:${100 - t.laengeLinie.y1}%"><b><span>Länge</span> ${t.laenge} cm</b></i>` : ''}<i class="mb deins" id="deins-brust" hidden></i><i class="mv deins" id="deins-laenge" hidden></i></div>` : ''
            }</div>
            ${linie ? '<button class="massknopf" id="massknopf" aria-pressed="false">cm am Bild</button>' : ''}
            <button class="lupenknopf" id="lupenknopf" type="button" aria-label="Fotos groß ansehen"><svg aria-hidden="true" viewBox="0 0 20 20"><circle cx="8.5" cy="8.5" r="6" /><path d="M13 13l5 5M8.5 5.5v6M5.5 8.5h6" /></svg>Lupe</button>
          </figure>
          ${fotos.map((f) => `<figure class="t-foto"><img src="${f.bild}" width="${f.b}" height="${f.h}" alt="${esc(f.text)}" loading="lazy" decoding="async" /><figcaption>${esc(f.text)}</figcaption></figure>`).join('')}
        </div>
        ${
          fotos.length
            ? `<div class="t-daumen" id="daumen" aria-label="Foto wählen">${[{ bild: t.bildKlein || t.bild, text: 'Ganze Ansicht' }, ...fotos]
                .map((f, i) => `<button aria-label="${esc(f.text)}" aria-pressed="${i === 0}" data-foto="${i}"><img src="${f.bild}" alt="" loading="lazy" /></button>`)
                .join('')}</div>`
            : ''
        }
      </div>
      <div class="t-daten">
        <h1><span>${esc(t.marke)}</span><span class="t-name">${esc(t.name)}</span></h1>
        <p class="t-preis" id="preis"></p>
        <p class="t-eins"><i aria-hidden="true"></i>Einzelstück · ${groesse(t.groesse)} · Zustand ${t.zustand} von 10</p>
        <div class="t-kauf">
          <button class="knopf voll" data-dazu="${t.id}">In die Tasche</button>
          <button class="knopf voll rahmen" id="halte" aria-pressed="false" hidden>Reservieren</button>
          <p class="t-lage" id="lage" aria-live="polite"></p>
        </div>
        <ol class="b-weg t-weg" aria-label="Versand, wenn du heute bestellst">
          <li class="war"><b>Heute</b><span>bestellt</span></li>
          <li><b>Bis ${weg.raus}</b><span>verschickt</span></li>
          <li><b>${weg.da}</b><span>bei dir (DE)</span></li>
        </ol>
        <p class="t-rang" id="rangzeile"></p>
        <ul class="t-zusage">
          <li><svg aria-hidden="true"><use href="#i-haken" /></svg><span>Versand mit DHL, ab ${euro(r.freiAb)} kostenlos, darunter ${euro(r.versand)}.</span></li>
          <li><svg aria-hidden="true"><use href="#i-haken" /></svg><span>14 Tage Rückgabe ab Zustellung. Original oder Geld zurück.</span></li>
          ${l.zahlung === 'stripe' ? '<li><svg aria-hidden="true"><use href="#i-haken" /></svg><span>Zahlung über Stripe: Karte, Apple Pay, Google Pay.</span></li>' : ''}
        </ul>
        ${
          hatMasse
            ? `<section class="t-masse" aria-labelledby="masse-h">
          <div class="t-masse-kopf"><h2 id="masse-h">Gemessen</h2><span class="sitz" id="sitz" hidden></span></div>
          <div id="pf-tabelle"></div>
          ${
            vergleichbar
              ? `<button class="zeilenknopf" id="pf-auf" aria-expanded="false" aria-controls="pf-form"></button>
          <form class="pf" id="pf-form" hidden>${formular('pf', meinMass)}</form>`
              : ''
          }
        </section>`
            : `<section class="t-masse" aria-labelledby="masse-h"><h2 id="masse-h">Gemessen</h2><p class="t-ohne">Für dieses Teil sind noch keine Maße eingetragen.</p></section>`
        }
        <div class="t-klappen">
          ${t.beschreibung ? `<details><summary>Zum Teil</summary><p>${esc(t.beschreibung)}</p></details>` : ''}
          <details><summary>Geprüft an vier Stellen</summary><ul>${PRUEFPUNKTE.map((p) => `<li><b>${p.wort}:</b> ${p.satz}</li>`).join('')}</ul></details>
          <details><summary>Versand und Rückgabe</summary><p>In 48 Stunden mit DHL. In Deutschland ab ${euro(r.freiAb)} kostenlos, darunter ${euro(r.versand)}; in die EU ${euro(r.versandEu)}. Du bekommst die Sendungsnummer per Mail und im Konto. 14 Tage Rückgabe: im Konto anmelden, wir schicken das Etikett.</p></details>
        </div>
      </div>
    </div>
    ${teileReihe(l, mehr, 'Mehr aus dem Laden', 'mehr-h')}`;

  $('#massknopf')?.addEventListener('click', (e) => {
    const k = e.currentTarget as HTMLElement;
    const an = k.getAttribute('aria-pressed') !== 'true';
    k.setAttribute('aria-pressed', String(an));
    k.textContent = an ? 'cm ausblenden' : 'cm am Bild';
    $('.mass', haupt).classList.toggle('an', an);
  });
  $('#halte').addEventListener('click', () => versuche(() => (laden().ich.reservierungen.some((x) => x.id === t.id) ? gibFrei(t.id) : reserviere(t.id))));

  // Am Handy liegen die Fotos nebeneinander: Daumen springen hin, beim Wischen wandert die Markierung mit
  const streifen = $('#streifen');
  const daumen = document.querySelector<HTMLElement>('#daumen');
  if (daumen) {
    const knoepfe = $$<HTMLButtonElement>('button', daumen);
    const bilder = [...streifen.children] as HTMLElement[];
    daumen.addEventListener('click', (e) => {
      const k = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
      if (k) streifen.scrollTo({ left: bilder[Number(k.dataset.foto)].offsetLeft, behavior: 'smooth' });
    });
    let ruhe = 0;
    streifen.addEventListener(
      'scroll',
      () => {
        clearTimeout(ruhe);
        ruhe = window.setTimeout(() => {
          const i = bilder.reduce((best, b, n) => (Math.abs(b.offsetLeft - streifen.scrollLeft) < Math.abs(bilder[best].offsetLeft - streifen.scrollLeft) ? n : best), 0);
          knoepfe.forEach((k, n) => k.setAttribute('aria-pressed', String(n === i)));
        }, 60);
      },
      { passive: true },
    );
  }

  // Passform: Vergleich mit dem eigenen Lieblingsteil, gilt auf allen Seiten
  const pfAuf = document.querySelector<HTMLElement>('#pf-auf');
  if (pfAuf) {
    const form = $<HTMLFormElement>('#pf-form');
    pfAuf.addEventListener('click', () => {
      form.hidden = !form.hidden;
      pfAuf.setAttribute('aria-expanded', String(!form.hidden));
      pfAufText();
      if (!form.hidden) form.querySelector<HTMLInputElement>('input')!.focus({ preventScroll: true });
    });
    binde(form, (m) => {
      meinMass = m;
      form.hidden = true;
      pfAuf.setAttribute('aria-expanded', 'false');
      zeigePassform(t, true);
    });
  }
  zeigePassform(t, false);
}

/** Tabelle, Urteil und deine Messlinien im Foto. `neu`: gerade verglichen, dann die Linien am Bild einschalten. */
function zeigePassform(t: Teil, neu: boolean) {
  const tab = document.querySelector<HTMLElement>('#pf-tabelle');
  if (!tab) return;
  const tm = masseVon(t);
  const v = vergleiche(t, meinMass);
  const mit = v.length > 0;
  // Zeilen: erst die vergleichbaren Maße in fester Reihenfolge, dann die übrigen des Teils
  const zeilen: { wort: string; cm: number; wie: string; x?: (typeof v)[number]; deins?: number }[] = [];
  for (const { k, wort, wie } of MASSE) if (tm[k] !== undefined) zeilen.push({ wort, cm: tm[k]!, wie, x: v.find((y) => y.k === k), deins: meinMass[k] });
  if (t.mass && !t.mass.wort.endsWith('Brust')) zeilen.unshift({ wort: t.mass.wort, cm: t.mass.cm, wie: '' });
  for (const m of t.masse ?? []) if (!zeilen.some((z) => z.wort === m.wort)) zeilen.push({ wort: m.wort, cm: m.cm, wie: '' });
  // die Messstelle kurz, auf jeder Breite gleich; am Handy passt sie so in der schmalen Spalte auf eine Zeile
  const KURZ: Record<string, string> = { 'Achsel zu Achsel': 'Achsel–Achsel', 'Kragen bis Saum': 'Kragen–Saum', 'Naht bis Bündchen': 'Naht–Bündchen', 'Naht zu Naht': 'Naht–Naht' };
  tab.innerHTML = `<table class="pf-tab${mit ? ' mit' : ''}"><thead><tr><th scope="col">Maß</th><th scope="col">Teil</th>${mit ? '<th scope="col">Mein Maß</th><th scope="col">Unterschied</th>' : ''}</tr></thead><tbody>${zeilen
    .map(
      (z) =>
        `<tr><th scope="row">${esc(z.wort)}${z.wie ? `<span>${KURZ[z.wie] ?? z.wie}</span>` : ''}</th><td><b>${z.cm} cm</b></td>${
          mit ? (z.x ? `<td>${z.deins} cm</td><td class="pf-d"><span><b>${z.x.d > 0 ? '+' : z.x.d < 0 ? '−' : '±'}${Math.abs(z.x.d)} cm</b><em class="pf-folge ${z.x.stufe}">${z.x.satz}</em></span></td>` : '<td class="pf-leer">–</td><td></td>') : ''
        }</tr>`,
    )
    .join('')}</tbody></table>${mit ? `<ul class="pf-grenzen">${GRENZEN}</ul>` : ''}`;
  const u = urteil(t, meinMass);
  const chip = $('#sitz');
  chip.hidden = !u;
  if (u) {
    chip.textContent = u.text;
    chip.className = `sitz ${u.klasse}`;
  }
  pfAufText();
  // Deine Brust und Länge als zweite, gestrichelte Linie im Foto, im selben Maßstab wie die des Teils
  const brust = document.querySelector<HTMLElement>('#deins-brust');
  const laenge = document.querySelector<HTMLElement>('#deins-laenge');
  const m = t.mass;
  if (brust && m && m.x0 !== undefined && m.x1 !== undefined && m.y !== undefined) {
    const x = v.find((y) => y.k === 'brust');
    brust.hidden = !x;
    if (x) {
      // auf der Linie des Teils mittig, im selben Maßstab; CSS schiebt sie 10 px darunter. Bei schräger Linie liegt
      // der Anfang auf der gedrehten Linie: Abstand entlang der Linie, in % der Breite bzw. Höhe umgerechnet.
      const w = ((m.w ?? 0) * Math.PI) / 180;
      const halb = ((m.x1 - m.x0) / 2) * (x.deins / x.teil);
      const entlang = (m.x1 - m.x0) / 2 - halb;
      const ar = t.b && t.h ? t.b / t.h : 0.75;
      const x0 = m.x0 + entlang * Math.cos(w);
      const y0 = m.y + entlang * Math.sin(w) * ar;
      brust.setAttribute('style', `--y:${y0.toFixed(2)}%;--x0:${x0.toFixed(2)}%;--x1:${(x0 + 2 * halb).toFixed(2)}%;--w:${m.w ?? 0}deg;--ab:${etikettAbstand(m.w ?? 0)}px`);
      brust.innerHTML = `<b><span>Meine Brust</span> ${x.deins} cm</b>`;
      const mass = brust.parentElement!;
      beobachteFuge(mass, brust);
      mass.style.setProperty('--innen', `${(Math.max(0, (x.teil - x.deins) / (2 * x.teil)) * 100).toFixed(2)}%`);
      mass.style.setProperty('--aussen', `${(Math.max(0, (x.deins - x.teil) / (2 * x.deins)) * 100).toFixed(2)}%`);
    }
  }
  if (laenge && t.laengeLinie) {
    const x = v.find((y) => y.k === 'laenge');
    laenge.hidden = !x;
    if (x) {
      const { y0, y1 } = t.laengeLinie;
      laenge.setAttribute('style', `top:${y0}%;bottom:${(100 - (y0 + (y1 - y0) * (x.deins / x.teil))).toFixed(2)}%`);
      laenge.innerHTML = `<b><span>Meine Länge</span> ${x.deins} cm</b>`;
    }
  }
  // Mit deinen Linien stehen die Etiketten des Teils auf der abgewandten Seite (Brust oben, Länge weiter rechts)
  brust?.parentElement?.classList.toggle('zwei', Boolean((brust && !brust.hidden) || (laenge && !laenge.hidden)));
  const knopf = document.querySelector<HTMLElement>('#massknopf');
  if (neu && mit && knopf && knopf.getAttribute('aria-pressed') !== 'true') knopf.click();
}

/** Zwei Brust-Schilder nebeneinander brauchen 16 px Fuge. Reicht die Linie dafür nicht, stehen sie untereinander
 *  (`.eng`). Gemessen statt geschätzt: Die Breite hängt an Linie, Schrift und Wort, nicht an der Fotobreite. */
function pruefeFuge(mass: HTMLElement) {
  const deins = mass.querySelector<HTMLElement>('.mb.deins b');
  const teil = mass.querySelector<HTMLElement>('.mb:not(.deins) b');
  mass.classList.remove('eng');
  if (!deins || !teil) return;
  // Lage im Layout, nicht auf dem Schirm: Beim Einblenden ziehen die Linien per `scale` auf, dann wäre die Breite 0
  const box = (b: HTMLElement) => {
    const linie = b.offsetParent as HTMLElement;
    const left = linie.offsetLeft + b.offsetLeft;
    const top = linie.offsetTop + b.offsetTop;
    return { left, right: left + b.offsetWidth, top, bottom: top + b.offsetHeight, w: b.offsetWidth };
  };
  const a = box(deins);
  const b = box(teil);
  if (!a.w || !b.w) return;
  if (a.top < b.bottom && b.top < a.bottom && a.right + 16 > b.left) mass.classList.add('eng');
}
let fugeBeob: ResizeObserver | null = null;
function beobachteFuge(mass: HTMLElement, brust: HTMLElement) {
  fugeBeob?.disconnect();
  fugeBeob = new ResizeObserver(() => pruefeFuge(mass));
  fugeBeob.observe(mass);
  fugeBeob.observe(brust);
  requestAnimationFrame(() => pruefeFuge(mass));
  void document.fonts.ready.then(() => pruefeFuge(mass));
}

// Preis, Rang, Stand und Reservierung folgen dem Laden
function zeigeStand() {
  const l = laden();
  const t = l.teile.find((x) => x.id === kennung);
  if (!t) return;
  const { ich, regeln: r } = l;
  const alt = ich.rabatt ? t.preis : t.alt;
  const fort = t.lage === 'verkauft';
  $('#preis').innerHTML = fort ? '<b>Verkauft</b>' : `<b>${euro(t.meinPreis)}</b>${alt ? `<s>${euro(alt)}</s>` : ''}${ich.rabatt ? `<em>${NAMEN[ich.stufe]} −${ich.rabatt} %</em>` : ''}`;
  $('#buehne').classList.toggle('verkauft', fort);

  // Was der Rang an diesem Teil bewirkt
  const gold = ich.stufe === 2 && ich.rabatt > 0;
  const mitRabatt = euro(Math.floor((t.preis * (100 - r.rabatt) + 50) / 100));
  const verbraucht = ich.reservVerbraucht.includes(t.drop);
  // Gold hat in jedem offenen Drop eine Reservierung; hier zählt die aus dem Drop dieses Teils
  const imDrop = ich.reservierungen.find((x) => x.drop === t.drop) ?? null;
  const meins = imDrop?.id === t.id;
  const anderes = imDrop && !meins ? l.teile.find((x) => x.id === imDrop.id) : null;
  const offenFuerAlle = t.frueh ? ` Für alle anderen öffnet Drop ${t.drop} am ${wann(t.dropStart)}.` : '';
  $('#rangzeile').innerHTML = fort
    ? ''
    : gold
      ? `<b>Gold:</b> ${r.rabatt} % sind abgezogen. ${meins ? 'Dieses Teil ist für dich reserviert.' : verbraucht ? `Deine Reservierung in Drop ${t.drop} ist aufgebraucht.` : imDrop ? `Deine Reservierung in Drop ${t.drop} liegt auf ${anderes ? `${esc(anderes.marke)} ${esc(anderes.name)}` : 'einem anderen Teil'}. Du kannst sie hierher umlegen; sie gilt weiter bis ${uhrzeit(imDrop.bis)}.` : `Deine Reservierung in Drop ${t.drop} ist noch frei.`}${offenFuerAlle}`
      : ich.rabatt
        ? `<b>Silber:</b> ${r.rabatt} % sind abgezogen. Noch ${Math.max(1, r.goldAb - ich.kaeufe)} ${r.goldAb - ich.kaeufe === 1 ? 'Kauf' : 'Käufe'} bis Gold: ${r.frueherStunden} Stunden früher im Drop und eine Reservierung.`
        : `Silber und Gold zahlen <b>${mitRabatt}</b>. Gold ist dazu ${r.frueherStunden}\u00a0Stunden früher im Drop und hat eine Reservierung pro\u00a0Drop. <a class="link" href="/#fragen">So geht der Rang</a>`;

  const halte = $('#halte');
  const darf = gold && (t.lage === 'frei' || t.lage === 'tasche') && !verbraucht;
  halte.hidden = !(darf || meins);
  halte.textContent = meins ? 'Reservierung aufheben' : imDrop ? `Reservierung hierher umlegen` : `Für ${r.reservStunden} Stunden reservieren`;
  halte.setAttribute('aria-pressed', String(meins));
  const frist = t.lage === 'tasche' && t.bis ? `In deiner Tasche, gesperrt bis ${new Date(t.bis * 1000).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr.` : '';
  $('#lage').textContent = meins
    ? `Für dich reserviert bis ${uhrzeit(imDrop!.bis)}. So lange kann es niemand sonst kaufen, danach ist es wieder frei. Kaufst du es, ist die Reservierung dieses Drops verbraucht.`
    : {
        frei: `In der Tasche ist es ${r.tascheMinuten} Minuten für dich gesperrt.`,
        tasche: frist,
        fremd: 'Liegt gerade in einer anderen Tasche. Wird es dort nicht gekauft, ist es gleich wieder frei.',
        reserviert: `Von einem Gold-Kunden reserviert${t.bis ? ` bis ${uhrzeit(t.bis)}` : ''}. Kauft er es nicht, ist es danach wieder frei.`,
        verkauft: 'Dieses Teil ist verkauft. Jedes gibt es nur einmal.',
      }[t.lage];
  // Preise der Empfehlungen
  $$('.t-mehr .stueck').forEach((el) => {
    const x = l.teile.find((y) => y.id === el.dataset.id);
    if (x) $('.preis', el).innerHTML = x.lage === 'verkauft' ? 'Verkauft' : `${euro(x.meinPreis)}${ich.rabatt ? `<s>${euro(x.preis)}</s>` : ''}`;
  });
}

hole(kennung)
  .then((l) => {
    const t = l.teile.find((x) => x.id === kennung);
    if (!t) {
      haupt.classList.remove('teilseite');
      haupt.innerHTML = `<div class="leer-seite"><h1>Dieses Teil ist nicht mehr da</h1><p class="text">Jedes Teil gibt es einmal. Vielleicht ist es verkauft, vielleicht gehört es zu einem Drop, der noch nicht offen ist.</p><a class="knopf" href="/#drop">Zum Drop</a></div>`;
      starteRahmen({ start: false });
      return;
    }
    zeichne(t);
    // Lupe: Hauptbild und weitere Fotos in voller Größe (hochskaliert, bis 2000 px)
    const lupe = starteLupe(`${t.marke} ${t.name}`, [{ bild: t.bild, b: t.b, h: t.h, text: t.bildtext || `${t.marke} ${t.name}` }, ...(t.fotos ?? [])]);
    haupt.addEventListener('click', (e) => {
      const z = e.target as HTMLElement;
      if (z.closest('#lupenknopf')) return lupe.oeffne(0, z.closest('button'));
      const fig = z.closest('.t-haupt .teil img, .t-foto img') ? z.closest<HTMLElement>('figure') : null;
      if (!fig) return;
      const alle = $$('#streifen > figure');
      lupe.oeffne(Math.max(0, alle.indexOf(fig)), $('#lupenknopf'));
    });
    starteRahmen({ start: false });
    aufAenderung(zeigeStand);
    zeigeStand();
  })
  .catch(() => {
    haupt.classList.remove('teilseite');
    haupt.innerHTML = `<div class="leer-seite"><h1>Der Laden ist gerade nicht erreichbar</h1><p class="text">Lade die Seite gleich noch einmal.</p></div>`;
  });
