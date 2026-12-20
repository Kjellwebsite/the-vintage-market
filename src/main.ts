// Startseite. Teile, Bestand, Rang und Tasche kommen aus dem Backend; diese Datei zeichnet und bewegt.
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Flip } from 'gsap/Flip';
import Lenis from 'lenis';
import { ApiFehler, alarm as meldeAlarm, aufAenderung, gibFrei, hole, jetzt, laden, reserviere } from './api';
import { $, $$, bild, esc, euro, groesse as groesseWort, NAMEN, par, ruhig, starteRahmen, uhrzeit, versuche, wann } from './rahmen';
import { binde, formular, hat, kurz, lies, urteil, type MeinMass, nahSatz } from './passform';
import { rabatt, stufe } from './rang';
import { starteAuslage } from './auslage';
import { fragen as fragenListe, GROESSEN, KATS, PRUEFPUNKTE } from './data';
import { strichcode } from './strichcode';

gsap.registerPlugin(ScrollTrigger, Flip);

/* ---------- Weiches Scrollen ---------- */
let lenis: Lenis | null = null;
if (!ruhig) {
  lenis = new Lenis({ lerp: 0.13 });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis!.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
}
const springe = (y: number, sofort = false) => {
  if (lenis) lenis.scrollTo(y, sofort ? { immediate: true } : { duration: 1.2 });
  else scrollTo({ top: y });
};
const zielLage = (el: HTMLElement) => el.getBoundingClientRect().top + scrollY - (el.id === 'titel' ? 0 : el.id === 'rang' ? 10 : 76);
// Sprungziele auf dieser Seite weich anfahren, auch wenn der Link "/#drop" heißt
document.addEventListener('click', (e) => {
  const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href*="#"], a[href="/"]');
  if (!a) return;
  const ziel = new URL(a.href);
  if (ziel.origin !== location.origin || ziel.pathname !== location.pathname) return;
  e.preventDefault();
  const el = ziel.hash.length > 1 ? document.querySelector<HTMLElement>(ziel.hash) : null;
  springe(el ? zielLage(el) : 0);
});

/* Titel: seit 12.12. ein Standbild, der Film (public/video/) wird nicht mehr geladen */
// Bewegte Hintergründe ruhen, solange sie nicht zu sehen sind
{
  const io = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle('aus', !e.isIntersecting)));
  $$('.schein').forEach((el) => io.observe(el));
}


/* ---------- Titel: seit 15.12. ein Foto (clean, Vorbild reviereclub.com). Das 3D-Logo dreht sich im Kopf (src/kopflogo.ts),
   der Titel-Körper von 13./14.12. (logo3d.ts mit koerper) wird hier nicht mehr geladen. ---------- */

/* ---------- Geprüft: vier Stellen am Teil, jede mit einer Linie zu ihrer Zeile im Prüfschein (seit 19.12.) ---------- */
let zieheLinien = () => {};
{
  const sektion = $('#geprueft');
  const pruefTeil = $('#pruef-teil');
  const pruefListe = $('#pruef-liste');
  const linien = document.querySelector<SVGSVGElement>('#sd-linien')!;
  PRUEFPUNKTE.forEach((p, i) => {
    pruefListe.insertAdjacentHTML('beforeend', `<li data-p="${i}" tabindex="0"><i>${i + 1}</i><div><b>${p.wort}</b><span>${p.satz}</span></div><svg class="sd-haken" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.2 3.1L13 4.6" /></svg></li>`);
    pruefTeil.insertAdjacentHTML('beforeend', `<i class="sd-punkt" data-p="${i}" style="left:${p.x}%;top:${p.y}%" aria-hidden="true">${i + 1}</i>`);
  });
  const zeigePunkt = (n: number | null) => $$('[data-p]', sektion).forEach((el) => el.classList.toggle('an', Number(el.dataset.p) === n));
  pruefListe.addEventListener('pointerover', (e) => {
    const li = (e.target as HTMLElement).closest<HTMLElement>('li[data-p]');
    if (li) zeigePunkt(Number(li.dataset.p));
  });
  pruefListe.addEventListener('focusin', (e) => zeigePunkt(Number((e.target as HTMLElement).closest<HTMLElement>('li[data-p]')?.dataset.p ?? -1)));
  pruefListe.addEventListener('pointerleave', () => zeigePunkt(null));
  // Vom Punkt waagerecht bis an den Bildrand, dann schräg zur Nummer der Zeile. Am Handy stehen Bild und Liste untereinander, ohne Linien.
  zieheLinien = () => {
    if (innerWidth <= 900) {
      linien.innerHTML = '';
      return;
    }
    const r0 = sektion.getBoundingClientRect();
    const rand = $('#pruef-teil').getBoundingClientRect().right - r0.left + 28;
    linien.setAttribute('viewBox', `0 0 ${r0.width.toFixed(0)} ${r0.height.toFixed(0)}`);
    linien.innerHTML = PRUEFPUNKTE.map((_, i) => {
      const a = $(`.sd-punkt[data-p="${i}"]`, pruefTeil).getBoundingClientRect();
      const z = $(`li[data-p="${i}"] > i`, pruefListe).getBoundingClientRect();
      const ax = a.left + a.width / 2 - r0.left;
      const ay = a.top + a.height / 2 - r0.top;
      const zx = z.left - r0.left;
      const zy = z.top + z.height / 2 - r0.top;
      return `<path data-p="${i}" pathLength="1" d="M${ax.toFixed(1)} ${ay.toFixed(1)}H${rand.toFixed(1)}L${(zx - 18).toFixed(1)} ${zy.toFixed(1)}H${zx.toFixed(1)}" />`;
    }).join('');
  };
  $('img', pruefTeil).addEventListener('load', () => zieheLinien());
  if (ruhig) sektion.classList.add('geprueft');
  else ScrollTrigger.create({ trigger: sektion, start: 'top 60%', once: true, onEnter: () => sektion.classList.add('geprueft') });
}

/** Strichcode mit lesbarer Zeile darunter */
const setzeCode = (el: Element | null, code: string, lesbar: string) => {
  if (!el || (el as HTMLElement).dataset.steht === code) return;
  (el as HTMLElement).dataset.steht = code;
  el.innerHTML = `${strichcode(code)}<span>${lesbar}</span>`;
};
const drei = (n: number) => String(n).padStart(3, '0');
const tagKurz = (ms: number) => {
  const d = new Date(ms);
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.`;
};
const stundeKurz = (ms: number) => {
  const d = new Date(ms);
  return d.getMinutes() ? `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')} Uhr` : `${d.getHours()} Uhr`;
};
const wochentag = (ms: number) => new Date(ms).toLocaleDateString('de-DE', { weekday: 'short' }).replace('.', '');

/* ---------- Alles, was den Stand des Ladens braucht ---------- */
function starteLaden() {
  const rahmen = starteRahmen({ start: true, sperre: (an) => (an ? lenis?.stop() : lenis?.start()) });
  const leiste = $('#unterleiste');
  const zeigeLeiste = () => leiste.classList.toggle('da', scrollY > innerHeight * 0.55);
  addEventListener('scroll', zeigeLeiste, { passive: true });
  zeigeLeiste();

  /* ----- Drop: Raster, Größen, Maße ----- */
  const raster = $('#raster');
  const wahl = $('#groessen');
  const katWahl = $('#kat-wahl');
  const stand = $('#drop-stand');
  let stuecke: HTMLElement[] = [];
  // Seit 12.12. stehen mehrere Drops im Katalog: erst alle freien Teile, dann der laufende Drop
  const standSatzKatalog = () => {
    const { drop: d, teile } = laden();
    const frei = teile.filter((t) => t.lage === 'frei').length;
    const ganz = `${frei} ${frei === 1 ? 'Teil' : 'Teile'} im Laden.`;
    return d && d.gesamt ? `${ganz} Drop ${d.nr}: noch ${d.rest} von ${d.gesamt} neuen. Jedes gibt es einmal.` : `${ganz} Jedes gibt es einmal.`;
  };
  let gezeichnet = '';
  let groesse = 'ALLE';
  let kategorie = 'Alle';
  const teilVon = (el: HTMLElement) => laden().teile.find((t) => t.id === el.dataset.id);

  function zeichneRaster() {
    const teile = laden().teile;
    const kennung = teile.map((t) => t.id).join('|');
    if (kennung === gezeichnet) return false;
    gezeichnet = kennung;
    // Umbau 12.12. nach noneofus: Bild, Marke, Name, Preis. Hinter dem Bild das Farbfeld mit der laufenden Marke (katalog.css).
    raster.innerHTML = teile
      .map((t, i) => {
        const marker = t.frueh ? '<span class="w-marke farbe">Gold: früher</span>' : t.alt ? `<span class="w-marke farbe">−${Math.round((1 - t.preis / t.alt) * 100)} %</span>` : t.marker ? `<span class="w-marke">${esc(t.marker)}</span>` : '';
        const titel = `${esc(t.marke)} ${esc(t.name)}`;
        // Seit 19.12. abends wie bei Reviere: Marke und Preis in einer Zeile, Name darunter, dann Größe und gemessene Zentimeter
        const masse = [t.mass?.cm ? `${t.mass.wort.split(',').pop()!.trim()} ${t.mass.cm} cm` : '', t.laenge ? `Länge ${t.laenge} cm` : ''].filter(Boolean).join(' · ');
        const roh = t.fotos?.[0]?.bild;
        return `<article class="ware zeig" data-g="${t.groesse}" data-k="${esc(t.kat)}" data-id="${t.id}" data-feld="${i % 3}">
    <a class="w-bild" href="/teil/${t.id}" aria-label="${titel} ansehen">
      <span class="w-teil">${bild(t, '(max-width: 760px) 50vw, (max-width: 1100px) 33vw, 25vw')}</span>
      ${roh ? `<img class="w-roh" data-src="${roh}" alt="" aria-hidden="true" decoding="async" />` : ''}
      ${marker}<span class="w-weg" data-weg>Verkauft</span>
    </a>
    <div class="w-unter">
      <a class="w-name" href="/teil/${t.id}" tabindex="-1"><b>${esc(t.marke)}</b><span>${esc(t.name)}</span></a>
      <p class="w-preis"><span data-preis></span></p>
      <p class="w-info"><b>${esc(groesseWort(t.groesse, false))}</b>${masse ? ` · ${esc(masse)}` : ''}</p>
    </div>
    <span class="sitz" data-sitz hidden></span>
    <span class="halt" data-halt hidden></span>
    <button class="halte" data-halte="${t.id}" aria-pressed="false" hidden>Reservieren</button>
  </article>`;
      })
      .join('');
    raster.insertAdjacentHTML(
      'beforeend',
      `<aside class="kt-ende" id="kt-ende" aria-label="Ende des Ladens"><p class="kt-ende-h">Das war alles.</p><p class="kt-ende-satz">Drop <b data-ende-nr></b> kommt <span data-ende-zeit></span>. Jedes Teil gibt es nur einmal.</p><a class="ld-knopf ld-hell" href="#alarm">Drop-Alarm setzen<svg aria-hidden="true" viewBox="0 0 16 16"><path d="M2 8h11M8 3l5 5-5 5" /></svg></a></aside>`,
    );
    // Beim ersten Überfahren lädt das Originalfoto des Teils (groß, deshalb erst bei Bedarf)
    if (!raster.dataset.roh && matchMedia('(hover: hover)').matches) {
      raster.dataset.roh = '1';
      raster.addEventListener('pointerover', (e) => {
        const roh = (e.target as HTMLElement).closest('.ware')?.querySelector<HTMLImageElement>('.w-roh[data-src]');
        if (roh) {
          roh.src = roh.dataset.src!;
          roh.removeAttribute('data-src');
          roh.addEventListener('load', () => roh.classList.add('da'), { once: true });
        }
      });
    }
    stuecke = $$('.ware', raster);
    // Filter: Kategorien und Größen, die es im Laden gerade gibt
    // immer dieselbe Reihenfolge, egal welches Teil gerade vorn steht
    const kats = ['Alle', ...[...new Set(teile.map((t) => t.kat))].sort((a, b) => a.localeCompare(b, 'de'))];
    const groessen = GROESSEN.filter((g) => teile.some((t) => t.groesse === g));
    if (!kats.includes(kategorie)) kategorie = 'Alle';
    if (groesse !== 'ALLE' && !groessen.includes(groesse)) groesse = 'ALLE';
    katWahl.innerHTML = kats.map((k) => `<button data-k="${esc(k)}" aria-pressed="${k === kategorie}">${esc(k)}</button>`).join('');
    wahl.innerHTML = [['ALLE', 'Alle Größen'], ...groessen.map((g) => [g, g])].map(([w, wort]) => `<button data-g="${w}" aria-pressed="${w === groesse}">${wort}</button>`).join('');
    return true;
  }

  // Preis je Rang, Stand des Teils und die Gold-Reservierung
  function zeigePreise() {
    const { ich } = laden();
    stuecke.forEach((el) => {
      const t = teilVon(el);
      if (!t) return;
      const alt = ich.rabatt ? t.preis : t.alt;
      const fort = t.lage === 'verkauft';
      $('[data-preis]', el).innerHTML = fort ? 'Verkauft' : `${euro(t.meinPreis)}${alt ? `<s>${euro(alt)}</s>` : ''}${ich.rabatt ? `<em>${NAMEN[ich.stufe]} −${ich.rabatt} %</em>` : ''}`;
      el.classList.toggle('verkauft', fort);
      el.classList.toggle('vergeben', t.lage === 'fremd' || t.lage === 'reserviert');
      $('[data-weg]', el).textContent = fort ? 'Verkauft' : t.lage === 'reserviert' ? 'Reserviert' : 'Gerade vergeben';
      const imDrop = ich.reservierungen.find((x) => x.drop === t.drop);
      const meins = imDrop?.id === t.id;
      const knopf = $('[data-halte]', el);
      const darf = stufe() === 2 && rabatt() > 0 && (t.lage === 'frei' || t.lage === 'tasche') && !ich.reservVerbraucht.includes(t.drop);
      knopf.hidden = !(darf && (!imDrop || meins));
      knopf.textContent = meins ? 'Reserviert' : 'Reservieren';
      knopf.setAttribute('aria-pressed', String(meins));
      const zeile = $('[data-halt]', el);
      zeile.hidden = !meins;
      if (meins) zeile.textContent = `Für dich reserviert bis ${uhrzeit(imDrop!.bis)}. Danach ist es wieder frei.`;
    });
  }

  // Die schwarze Fläche gleitet zum gewählten Chip
  function setzeGleiter() {
    [wahl, katWahl].forEach((gruppe) => {
      const an = gruppe.querySelector<HTMLElement>('button[aria-pressed="true"]');
      const g = gruppe.querySelector<HTMLElement>('.gleiter');
      if (!an || !g) return;
      g.style.width = `${an.offsetWidth}px`;
      g.style.transform = `translateX(${an.offsetLeft}px)`;
      // Steht die Fläche, trägt der Chip sein Schwarz selbst. Nur beim Wechsel ist er kurz durchsichtig.
      const vorher = gruppe.querySelector<HTMLElement>('button.steht');
      if (vorher === an) return;
      vorher?.classList.toggle('steht', false);
      if (!vorher) an.classList.add('steht');
      else window.setTimeout(() => an.getAttribute('aria-pressed') === 'true' && an.classList.add('steht'), 520);
    });
  }
  function filtere(g: string, k = kategorie, bewegt = true) {
    groesse = g;
    kategorie = k;
    $$('button', wahl).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.g === g)));
    $$('button', katWahl).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.k === k)));
    setzeGleiter();
    const vorher = ruhig || !bewegt ? null : Flip.getState(stuecke);
    let n = 0;
    let eine = 0;
    stuecke.forEach((el) => {
      const passt = (g === 'ALLE' || el.dataset.g === g || el.dataset.g === 'ONE') && (k === 'Alle' || el.dataset.k === k);
      el.style.display = passt ? '' : 'none';
      if (passt && el.dataset.g === 'ONE' && g !== 'ALLE') eine++;
      else if (passt) n++;
    });
    if (vorher)
      Flip.from(vorher, {
        duration: 0.6,
        ease: 'power3.inOut',
        absolute: true,
        onEnter: (els) => gsap.fromTo(els, { opacity: 0, scale: 0.96 }, { opacity: 1, scale: 1, duration: 0.45, delay: 0.15 }),
        onLeave: (els) => gsap.to(els, { opacity: 0, scale: 0.96, duration: 0.3 }),
      });
    const alarmLink = `<a href="#alarm">Alarm für den nächsten Drop</a>`;
    if (!stuecke.length) stand.innerHTML = `Gerade ist alles weg. ${alarmLink}`;
    else if (g === 'ALLE' && k === 'Alle') stand.textContent = standSatzKatalog();
    else if (n + eine === 0) stand.innerHTML = `Dazu ist gerade nichts mehr da. ${alarmLink}`;
    else if (n === 0) stand.textContent = `In ${g} ist gerade nur One Size da.`;
    else stand.textContent = `${n} von ${stuecke.length}${k === 'Alle' ? '' : `, ${k}`}${g === 'ALLE' ? '' : ` in ${g}`}${eine ? `, dazu ${eine} in One Size` : ''}. Gemessen, nicht geschätzt.`;
    zeigeSitz();
    setzeEnde();
    setTimeout(() => ScrollTrigger.refresh(), 700);
  }
  // Die Ende-Kachel füllt die letzte Reihe; ist sie voll, steht die Kachel allein in einer neuen Reihe
  function setzeEnde() {
    const ende = document.querySelector<HTMLElement>('#kt-ende');
    if (!ende) return;
    const n = stuecke.filter((el) => el.style.display !== 'none').length;
    ende.hidden = n === 0;
    const spalten = getComputedStyle(raster).gridTemplateColumns.split(' ').filter(Boolean).length || 1;
    ende.style.gridColumn = `span ${spalten - (n % spalten)}`;
    const z = dropZiel();
    $('[data-ende-nr]', ende).textContent = String(z.nr);
    $('[data-ende-zeit]', ende).textContent = `${new Date(z.zeit).toLocaleDateString('de-DE', { weekday: 'long' })}, ${tagKurz(z.zeit)}, um ${stundeKurz(z.zeit)}`;
  }
  addEventListener('resize', () => setzeEnde());
  wahl.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('button');
    if (b) filtere(b.dataset.g!);
  });
  katWahl.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('button');
    if (b) filtere(groesse, b.dataset.k!);
  });
  raster.addEventListener('click', (e) => {
    const z = e.target as HTMLElement;
    const halte = z.closest<HTMLElement>('[data-halte]');
    if (halte) versuche(() => (laden().ich.reservierungen.some((x) => x.id === halte.dataset.halte) ? gibFrei(halte.dataset.halte!) : reserviere(halte.dataset.halte!)));
  });

  /* ----- Kategorien: Foto wählt den Filter ----- */
  function zeichneKats() {
    $('#kats').innerHTML = KATS.map((k) => {
      const n = laden().teile.filter((x) => (k.kat === 'Alle' || x.kat === k.kat) && x.lage !== 'verkauft').length;
      return `<a class="kat zeig" href="#drop" data-kat="${k.kat}"><img src="/img/${k.bild}.webp" srcset="/img/${k.bild}-s.webp 480w, /img/${k.bild}.webp 900w" sizes="(max-width: 760px) 78vw, 25vw" width="900" height="1200" alt="${k.text}" loading="lazy" decoding="async" /><span class="kat-schrift"><b class="gross">${k.wort}</b><span class="klein">${n} ${n === 1 ? 'Teil' : 'Teile'} im Laden</span></span></a>`;
    }).join('');
  }
  $('#kats').addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest<HTMLElement>('[data-kat]');
    if (a && (a.dataset.kat === 'Alle' || laden().teile.some((t) => t.kat === a.dataset.kat))) filtere('ALLE', a.dataset.kat!);
  });

  /* ----- Mein Maß: Abgleich mit dem eigenen Lieblingsteil (src/passform.ts) ----- */
  const mmForm = $<HTMLFormElement>('#meinmass');
  const mmAuf = $('#mm-auf');
  let meinMass: MeinMass = lies();
  mmForm.innerHTML = formular('mm', meinMass);
  function zeigeSitz() {
    let gut = 0;
    let nah = 0;
    const folgen = new Set<string>();
    stuecke.forEach((el) => {
      const t = teilVon(el);
      const s = t ? urteil(t, meinMass) : null;
      const z = $('[data-sitz]', el);
      z.hidden = !s;
      if (s) {
        z.textContent = s.text;
        z.className = `sitz ${s.klasse}`;
        if (s.klasse === 'gut') gut++;
        if (s.klasse === 'nah') {
          nah++;
          folgen.add(s.folge);
        }
      }
    });
    const gesetzt = hat(meinMass);
    mmText();
    mmAuf.classList.toggle('gesetzt', gesetzt);
    if (gesetzt && groesse === 'ALLE' && kategorie === 'Alle' && stuecke.length) {
      // dieselben Wörter wie Urteil, Tabelle und Legende: „passt wie deine Jacke“, „sitzt lockerer“, „ist etwas länger“
      const teile = (n: number) => `${n} ${n === 1 ? 'Teil passt' : 'Teile passen'}`;
      stand.textContent = gut
        ? `${teile(gut)} wie deine Jacke${nah ? `, ${nah} ${nah === 1 ? 'weiteres' : 'weitere'} ${nahSatz(folgen, nah)}` : ''}. An jeder Jacke und Weste steht, ob sie passt.`
        : nah
          ? `${nah} ${nah === 1 ? 'Teil' : 'Teile'} ${nahSatz(folgen, nah)}, keins passt wie deine Jacke. An jeder steht, was anders sitzt.`
          : 'Keine Jacke passt zu deinem Maß. An jeder steht, was anders sitzt.';
    }
  }
  /** Zu nennt der Schalter dein Maß, offen nur „schließen“: Die Werte stehen dann in den Feldern */
  function mmText() {
    mmAuf.textContent = !mmForm.hidden ? 'Mein Maß schließen' : hat(meinMass) ? `Mein Maß in cm: ${kurz(meinMass)}\u00a0·\u00a0Ändern` : 'Mein Maß';
  }
  mmAuf.addEventListener('click', () => {
    const auf = mmForm.hidden;
    mmForm.hidden = !auf;
    mmAuf.setAttribute('aria-expanded', String(auf));
    mmText();
    if (!auf) return;
    if (!ruhig) gsap.from(mmForm, { height: 0, opacity: 0, paddingTop: 0, paddingBottom: 0, duration: 0.45, ease: 'power3.out', clearProps: 'height,opacity,paddingTop,paddingBottom' });
    mmForm.querySelector<HTMLInputElement>('input')!.focus({ preventScroll: true });
  });
  binde(mmForm, (m) => {
    meinMass = m;
    filtere(groesse, kategorie, false);
    if (hat(m)) {
      mmForm.hidden = true;
      mmAuf.setAttribute('aria-expanded', 'false');
    }
    mmText();
  });

  /* ----- Gold-Vorzugang: Wer Gold ist, sieht den neuen Drop schon; alle anderen sehen, dass er läuft und wann sie dran sind ----- */
  const vorab = $('#vorab');
  function zeigeVorab() {
    const { naechster: n, regeln: r } = laden();
    const s = n ? Math.round(n.start - jetzt() / 1000) : 0;
    if (!n || !n.goldOffen || !n.teile || s <= 0) return void (vorab.hidden = true);
    const uhr = `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    const teile = `${n.teile} ${n.teile === 1 ? 'Teil' : 'Teile'}`;
    vorab.hidden = false;
    const tag = wann(n.start);
    vorab.innerHTML = n.offenFuerMich
      ? `<span><b>Gold-Vorzugang:</b> Drop ${n.nr} mit ${teile} ist für dich schon offen. Alle anderen kommen am ${tag} dazu (noch <b>${uhr}</b>).</span>`
      : `<span><b>Drop ${n.nr} läuft schon für Gold:</b> ${teile}, ${r.frueherStunden} Stunden vor allen anderen. Für dich öffnet er am ${tag} (noch <b>${uhr}</b>).</span><a class="link" href="#fragen">So wirst du Gold</a>`;
  }
  setInterval(zeigeVorab, 1000);

  /* ----- Stand des Drops an Titel und Leiste ----- */
  function zeigeDrop() {
    const { drop } = laden();
    $$('[data-dropstand]').forEach((el) => (el.innerHTML = drop ? `Drop ${drop.nr} läuft: noch <b>${drop.rest}</b> von ${drop.gesamt} Teilen` : 'Der nächste Drop ist in Arbeit'));
    $$('[data-rest]').forEach((el) => (el.textContent = String(drop?.rest ?? 0)));
    $$('[data-restwort]').forEach((el) => (el.textContent = drop?.rest === 1 ? 'Teil' : 'Teile'));
    $$('[data-dropname]').forEach((el) => (el.textContent = drop ? `Drop ${drop.nr}` : 'Drop'));
    // Das Drop-Etikett im Titel
    $$('[data-dropnr]').forEach((el) => (el.textContent = drop ? String(drop.nr) : ''));
    // Ein Drop ohne Teile ist noch nicht gepackt (im Schaufenster nie, im Backend möglich)
    const leer = !!drop && drop.gesamt === 0;
    $$('[data-dropda]').forEach((el) => (el.textContent = !drop ? 'kommt Freitag' : leer ? 'wird gepackt' : 'ist da'));
    $$('[data-vongesamt]').forEach((el) => (el.textContent = drop && !leer ? `von ${drop.gesamt}` : ''));
    if (leer) $$('[data-rest]').forEach((el) => (el.textContent = '–'));
    const frei = laden().teile.filter((t) => t.lage !== 'verkauft').length;
    $$('[data-heldzeile]').forEach(
      (el) =>
        (el.textContent = !drop
          ? `Der nächste Drop kommt Freitag um 18 Uhr. Im Laden: ${frei} Teile.`
          : leer
            ? `Im Laden: ${frei} Teile aus den letzten Drops. Jedes gibt es nur einmal.`
            : `Noch ${drop.rest} von ${drop.gesamt} Teilen frei. Jedes gibt es nur einmal.`),
    );
    $$('[data-dropzeit-zeile]').forEach((el) => (el.textContent = drop ? `Drop ${drop.nr} · seit ${wochentag(drop.start * 1000)} ${tagKurz(drop.start * 1000)}, ${stundeKurz(drop.start * 1000)}` : 'Jeden Freitag um 18 Uhr'));
    $$('[data-dropzeit]').forEach((el) => (el.textContent = drop ? `${wochentag(drop.start * 1000)} ${tagKurz(drop.start * 1000)}, ${stundeKurz(drop.start * 1000)}` : '–'));
    if (drop) setzeCode(document.querySelector('[data-code="TVM-DROP"]'), `TVM-${drei(drop.nr)}-${tagKurz(drop.start * 1000).replace(/\./g, '')}`, `TVM ${drei(drop.nr)} · ${tagKurz(drop.start * 1000)}`);
    zeichneLieferschein();
    zeigeVorab();
  }

  /* ----- Lieferschein im Titel: die Teile des laufenden Drops; ist er leer, die neuesten Teile im Laden ----- */
  const liste = document.querySelector<HTMLElement>('#sd-liste');
  const vorschau = document.querySelector<HTMLElement>('#sd-vorschau');
  const foto = document.querySelector<HTMLElement>('#sd-foto');
  let lieferKennung = '';
  // 120-px-Vorschau (tools/minibilder.mjs); fehlt sie, etwa bei neu hochgeladenen Teilen, kommt das Kleinbild
  const mini = (t: { bild: string; bildKlein: string }) => (t.bildKlein?.endsWith('-s.webp') ? t.bildKlein.replace(/-s\.webp$/, '-mini.webp') : t.bildKlein || t.bild);
  liste?.addEventListener(
    'error',
    (e) => {
      const img = e.target as HTMLImageElement;
      if (img.dataset?.ersatz && img.src !== new URL(img.dataset.ersatz, location.href).href) img.src = img.dataset.ersatz;
    },
    true,
  );
  function zeichneLieferschein() {
    if (!liste) return;
    const { drop, teile } = laden();
    let reihe = drop ? teile.filter((t) => t.drop === drop.nr) : [];
    let kopf = drop ? `Drop ${drop.nr} · ${reihe.length} ${reihe.length === 1 ? 'Teil' : 'Teile'}` : '';
    if (!reihe.length) {
      reihe = teile.filter((t) => t.lage !== 'verkauft');
      kopf = 'Neu im Laden';
    }
    reihe = reihe.slice(0, 10);
    const frei = teile.filter((t) => t.lage !== 'verkauft').length;
    $('[data-inhalt-stand]').textContent = kopf;
    $('[data-alle-zahl]').textContent = `${frei} ${frei === 1 ? 'Teil' : 'Teile'}`;
    const kennung = reihe.map((t) => `${t.id}:${t.lage}:${t.meinPreis}`).join('|');
    if (kennung === lieferKennung) return;
    lieferKennung = kennung;
    liste.innerHTML = reihe
      .map((t, i) => {
        const weg = t.lage === 'verkauft';
        return `<li${weg ? ' class="weg"' : ''}><a href="/teil/${t.id}" data-id="${t.id}"><span class="sd-pos">${String(i + 1).padStart(2, '0')}</span><span class="sd-mini"><img src="${mini(t)}" data-ersatz="${t.bildKlein || t.bild}" width="52" height="52" alt="" decoding="async" /></span><span class="sd-was"><b>${esc(t.marke)}</b><span>${esc(t.name)}</span></span><span class="sd-gr">${esc(groesseWort(t.groesse, false))}</span><span class="sd-preis">${weg ? 'Verkauft' : euro(t.meinPreis)}</span></a></li>`;
      })
      .join('');
  }
  // Mit der Maus: die Zeile zeigt ihr Teil groß im Foto, das Etikett bleibt kleben
  if (liste && vorschau && foto && matchMedia('(hover: hover) and (min-width: 901px)').matches) {
    let zeigt = '';
    const zeigeTeil = (id: string | null) => {
      if (id === zeigt) return;
      zeigt = id ?? '';
      const t = id ? laden().teile.find((x) => x.id === id) : null;
      if (!t?.bild) return foto.classList.remove('zeigt');
      const img = new Image();
      img.alt = '';
      img.decoding = 'async';
      img.src = t.bild;
      img.onload = () => {
        if (zeigt !== t.id) return;
        foto.style.setProperty('--et-h', `${$('#drop-etikett').offsetHeight}px`);
        vorschau.replaceChildren(img);
        foto.classList.add('zeigt');
      };
    };
    liste.addEventListener('pointerover', (e) => zeigeTeil((e.target as HTMLElement).closest<HTMLElement>('a[data-id]')?.dataset.id ?? null));
    liste.addEventListener('focusin', (e) => zeigeTeil((e.target as HTMLElement).closest<HTMLElement>('a[data-id]')?.dataset.id ?? null));
    liste.addEventListener('pointerleave', () => zeigeTeil(null));
    liste.addEventListener('focusout', (e) => !liste.contains(e.relatedTarget as Node) && zeigeTeil(null));
  }

  /* ----- Uhr bis zum nächsten Drop ----- */
  function naechsterFreitag() {
    const d = new Date(jetzt());
    const ziel = new Date(d);
    ziel.setDate(d.getDate() + ((5 - d.getDay() + 7) % 7));
    ziel.setHours(18, 0, 0, 0);
    if (ziel <= d) ziel.setDate(ziel.getDate() + 7);
    return ziel.getTime();
  }
  // Ziel der Uhr: für Gold der frühe Zugang, sonst der Start für alle. Ohne geplanten Drop gilt der Rhythmus (Freitag, 18 Uhr).
  function dropZiel() {
    const { naechster, drop, regeln, ich } = laden();
    const gold = ich.stufe === 2 && ich.rabatt > 0;
    const start = naechster ? naechster.start * 1000 : naechsterFreitag();
    const frueh = start - regeln.frueherStunden * 3_600_000;
    const drin = gold && frueh <= jetzt(); // Gold ist schon im neuen Drop
    return { nr: naechster?.nr ?? (drop?.nr ?? 0) + 1, zeit: gold && !drin ? frueh : start, gold, drin, notiz: naechster?.notiz ?? '' };
  }
  const uhrFelder = $$('#uhr b');
  const hinweis = $('#alarm-hinweis');
  function zeigeAlarm() {
    const z = dropZiel();
    $('#alarm-h').textContent = z.drin ? `Drop ${z.nr} ist für dich offen. Für alle startet er in` : z.gold ? `Drop ${z.nr} öffnet für dich in` : `Drop ${z.nr} startet in`;
    $('#alarm-wann').textContent = `${new Date(z.zeit).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}, ${new Date(z.zeit).toLocaleTimeString('de-DE', { hour: 'numeric', minute: '2-digit' }).replace(':00', '')} Uhr${z.gold && !z.drin ? `. Gold: ${laden().regeln.frueherStunden} Stunden vor allen anderen.` : ''}`;
    const vorschau = $('#alarm-vorschau');
    vorschau.hidden = !z.notiz;
    vorschau.textContent = `Kommt in Drop ${z.nr}: ${z.notiz}`;
    $$('[data-naechster]').forEach((el) => (el.textContent = `Drop ${z.nr} in`));
    setzeCode(document.querySelector('[data-code="TVM-NEXT"]'), `TVM-${drei(z.nr)}-${tagKurz(z.zeit).replace(/\./g, '')}`, `TVM ${drei(z.nr)} · ${tagKurz(z.zeit)}`);
    if (!hinweis.dataset.fest) hinweis.textContent = 'Eine Mail kurz vor jedem Drop, sonst nichts. Abmelden mit einem Klick. Deine Adresse geben wir nicht weiter.';
  }
  let abgelaufen = false;
  function uhr() {
    const z = dropZiel();
    const s = Math.max(0, Math.floor((z.zeit - jetzt()) / 1000));
    // Der Drop ist da: Stand neu holen, die Teile erscheinen
    if (s === 0 && !abgelaufen) {
      abgelaufen = true;
      setTimeout(() => hole().catch(() => {}), 1200);
    } else if (s > 0) abgelaufen = false;
    const kurz = s >= 86400 ? `${Math.floor(s / 86400)} ${s < 172800 ? 'Tag' : 'Tage'} ${Math.floor(s / 3600) % 24} Std` : `${Math.floor(s / 3600)} Std ${Math.floor(s / 60) % 60} Min`;
    const lu = $('#leiste-uhr');
    if (lu.textContent !== kurz) lu.textContent = kurz;
    const zs = document.querySelector('[data-zs-uhr]');
    if (zs && zs.textContent !== kurz) zs.textContent = kurz;
    [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60].forEach((w, i) => {
      const txt = String(w).padStart(2, '0');
      const feld = uhrFelder[i];
      const alt = feld.dataset.z ?? '';
      if (alt === txt) return;
      feld.dataset.z = txt;
      feld.setAttribute('aria-label', txt);
      // nur die Ziffer rollt, die sich geändert hat
      feld.innerHTML = [...txt].map((zf, n) => `<span class="ziffer${alt && alt[n] !== zf ? ' rollt' : ''}" aria-hidden="true">${zf}</span>`).join('');
    });
  }
  setInterval(uhr, 1000);

  const form = $<HTMLFormElement>('#alarm-form');
  const setzeHinweis = (html: string, art: 'ok' | 'fehler') => {
    hinweis.className = `alarm-hinweis ${art}`;
    hinweis.dataset.fest = '1';
    hinweis.innerHTML = html;
  };
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const mail = $<HTMLInputElement>('#mail').value.trim();
    try {
      const a = await meldeAlarm(mail);
      setzeHinweis(a.bestaetigt ? 'Steht. Vor dem nächsten Drop hast du Post.' : `Fast fertig: Wir haben dir eine Mail geschickt. Ein Klick auf den Link darin, dann steht dein Alarm.${a.entwurfLink ? ` <a href="${a.entwurfLink}">Entwurf: Link hier bestätigen</a>` : ''}`, 'ok');
      form.reset();
    } catch (err) {
      setzeHinweis(err instanceof ApiFehler ? esc(err.text) : 'Das hat gerade nicht geklappt.', 'fehler');
    }
  });
  const alarmStand = par.get('alarm');
  if (alarmStand) setzeHinweis({ ja: 'Dein Alarm steht. Vor dem nächsten Drop hast du Post.', ab: 'Du bist abgemeldet. Es kommt keine Mail mehr.' }[alarmStand] ?? 'Dieser Link gilt nicht mehr. Trag dich einfach noch einmal ein.', alarmStand === 'unbekannt' ? 'fehler' : 'ok');

  /* ----- Fragen ----- */
  const fragen = $('#fragen-liste');
  fragen.innerHTML = fragenListe(laden().regeln)
    .map((q, i) => `<div class="frage zeig"><button aria-expanded="${i === 0}" aria-controls="a${i}">${q.f}<svg aria-hidden="true"><use href="#i-plus" /></svg></button><div class="frage-antwort" id="a${i}"><div><p>${q.a}</p></div></div></div>`)
    .join('');
  fragen.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('button');
    if (!b) return;
    const auf = b.getAttribute('aria-expanded') !== 'true';
    $$('button', fragen).forEach((x) => x.setAttribute('aria-expanded', 'false'));
    b.setAttribute('aria-expanded', String(auf));
    setTimeout(() => ScrollTrigger.refresh(), 550);
  });

  /* Der Rang-Abschnitt ist seit 15.12. abends von der Startseite weg (Kjell: Ränge raus). Der Rang selbst gilt weiter:
     Teil-Seite, Tasche, Kasse, Danke und Konto zeigen ihn, die Fragen erklären ihn. Alter Stand: alt/vor-rang-1512/ */
  // In der Auslage auch: Dort stehen Preis und „In die Tasche“ unten, die Leiste würde sie verdecken (11.12.)
  new IntersectionObserver(([e]) => leiste.classList.toggle('weg', e.isIntersecting), { rootMargin: '-45% 0px -45% 0px' }).observe($('#auslage'));

  /* ----- Zeichnen, und neu zeichnen bei jeder Änderung des Stands ----- */
  function zeige(bewegt: boolean) {
    const neu = zeichneRaster();
    if (neu) {
      zeichneKats();
      filtere(groesse, kategorie, false);
      if (bewegt) ScrollTrigger.refresh();
    } else {
      const d = laden().drop;
      if (groesse === 'ALLE' && kategorie === 'Alle' && !meinMass.brust && d && stuecke.length) stand.textContent = standSatzKatalog();
    }
    zeigePreise();
    zeigeDrop();
    zeigeAlarm();
    uhr();
  }
  // Auslage über dem Raster: dieselben Daten, bildschirmhoch
  // Seit 15.12. ruht die Auslage (clean); ihr Abschnitt steht noch mit hidden im HTML
  const auslage = $('#auslage').hidden ? { zeige() {} } : starteAuslage();
  aufAenderung(() => {
    auslage.zeige();
    zeige(true);
  });
  auslage.zeige();
  zeige(false);
  return { rahmen, setzeGleiter };
}

/* ---------- Auftritt ---------- */
function auftritt() {
  zieheLinien();
  if (ruhig) return;
  // Der Titel steht, Unter- und Oberzeile und Knöpfe steigen kurz auf (die Überschrift selbst bleibt still, sonst verzögert sie das LCP)
  gsap.from('.ld-held-ueber, .ld-held-zeile, .ld-knoepfe', { y: 16, opacity: 0, duration: 0.7, ease: 'power3.out', stagger: 0.08, delay: 0.15, clearProps: 'transform,opacity' });
  gsap.from('.ld-held h1', { y: 28, duration: 0.9, ease: 'power3.out', delay: 0.05, clearProps: 'transform' });
  ScrollTrigger.batch('.zeig', { start: 'top 94%', once: true, onEnter: (els) => gsap.from(els, { y: 18, opacity: 0, duration: 0.6, ease: 'power3.out', stagger: 0.05, clearProps: 'transform,opacity' }) });
}

let setzeGleiter = () => {};
const schriftDa = document.fonts?.ready ?? Promise.resolve();
let warte = 0;
addEventListener('resize', () => {
  clearTimeout(warte);
  warte = window.setTimeout(() => {
    setzeGleiter();
    ScrollTrigger.refresh();
    zieheLinien();
  }, 180);
});

// Der Titel steht sofort; alles Weitere, sobald der Laden geantwortet hat
hole()
  .then(() => {
    setzeGleiter = starteLaden().setzeGleiter;
  })
  .catch((fehler) => {
    // Programmfehler nicht verschlucken: Er steht in der Konsole, der Kunde sieht den Hinweis
    console.error(fehler);
    $('#drop-stand').textContent = 'Der Laden ist gerade nicht erreichbar. Lade die Seite gleich noch einmal.';
    document.documentElement.classList.add('ohne-laden');
  })
  .finally(() => schriftDa.then(() => {
      setzeGleiter();
      requestAnimationFrame(auftritt);
      ScrollTrigger.refresh();
    }),
  );

// Sprungziel aus der Adresse: nachgeladene Bilder verschieben die Seite, deshalb ein paar Mal nachsetzen.
addEventListener('load', () => {
  const zielEl = location.hash.length > 1 ? document.querySelector<HTMLElement>(location.hash) : null;
  if (!zielEl) return;
  let selbst = false;
  const stopp = () => (selbst = true);
  addEventListener('wheel', stopp, { once: true, passive: true });
  addEventListener('touchstart', stopp, { once: true, passive: true });
  const setze = (rest: number) => {
    if (selbst) return;
    springe(zielLage(zielEl), true);
    if (rest > 0) setTimeout(() => setze(rest - 1), 450);
  };
  setze(6);
});
