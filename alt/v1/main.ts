import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Flip } from 'gsap/Flip';
import Lenis from 'lenis';
import { anzahlKaeufe, aufAenderung, initRang, istVerkauft, kaufe, preisFuer, rabatt, reserviere, reserviert, STUFEN, stufe } from './rang';
import { BAND, FEED, FRAGEN, FREI_AB, GROESSEN, KATEGORIEN, KATS, MARKEN, PRUEFPUNKTE, STIMMEN, TEILE, TITELBILDER, VERKAUFT, type Teil } from './data';

gsap.registerPlugin(ScrollTrigger, Flip);

const $ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<T>(s)!;
const $$ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll<T>(s)];
const ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches || new URLSearchParams(location.search).has('ruhe');
const maus = matchMedia('(hover: hover) and (pointer: fine)').matches;
// Bild mit kleiner Fassung fürs Handy: der Browser wählt nach Breite
const satz = (name: string, breit: number, klein: number, sizes: string) => `srcset="/img/${name}-s.webp ${klein}w, /img/${name}.webp ${breit}w" sizes="${sizes}"`;
const euro = (n: number) => `${n.toLocaleString('de-DE', n % 1 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : {})} €`;

/* ---------- Entwurf: Akzent und Schrift wählen (steht in der Adresse) ---------- */
// Name, Fläche, als Schrift auf Schwarz, Schrift auf der Fläche, Marker auf hellem Grund
const AKZENTE = [
  ['pistazie', '#d3e2a4', '#d3e2a4', '#0a0a0a', '#0a0a0a'],
  ['gelb', '#ffd60a', '#ffd60a', '#0a0a0a', '#0a0a0a'],
  ['limette', '#c8ff2e', '#c8ff2e', '#0a0a0a', '#0a0a0a'],
  ['mint', '#4ff0b7', '#4ff0b7', '#0a0a0a', '#0a0a0a'],
  ['eisblau', '#8fdcff', '#8fdcff', '#0a0a0a', '#0a0a0a'],
  ['flieder', '#b7a3ff', '#b7a3ff', '#0a0a0a', '#6a4dff'],
  ['pink', '#ff3d8b', '#ff5c9d', '#0a0a0a', '#ff3d8b'],
  ['orange', '#ff5a1f', '#ff6a33', '#0a0a0a', '#ff5a1f'],
  ['rost', '#c8632e', '#e0773f', '#0a0a0a', '#c8632e'],
  ['salbei', '#adc2b9', '#adc2b9', '#0a0a0a', '#56706a'],
  ['kobalt', '#2447ff', '#7b93ff', '#ffffff', '#2447ff'],
  ['violett', '#7c3cff', '#a988ff', '#ffffff', '#7c3cff'],
  ['weiss', '#ffffff', '#ffffff', '#0a0a0a', '#0a0a0a'],
];
const SCHRIFTEN = [['breit', 'Breit'], ['schmal', 'Schmal'], ['grotesk', 'Grotesk']];
{
  const par = new URLSearchParams(location.search);
  const wahl = { akzent: par.get('akzent') || 'pistazie', schrift: par.get('schrift') || 'breit' };
  // Grundfarbe Weiß (Kjell 02.12.); die dunkle Fassung bleibt mit ?thema=dunkel erreichbar
  document.documentElement.dataset.thema = par.get('thema') === 'dunkel' ? 'dunkel' : 'hell';
  const setze = () => {
    const f = AKZENTE.find((x) => x[0] === wahl.akzent) ?? AKZENTE[0];
    const st = document.documentElement.style;
    st.setProperty('--akzent', f[1]);
    st.setProperty('--akzent-text', f[2]);
    st.setProperty('--auf', f[3]);
    st.setProperty('--akzent-hell', f[4]);
    document.documentElement.dataset.akzent = f[0];
    document.documentElement.dataset.schrift = wahl.schrift;
    document.querySelectorAll<HTMLElement>('#wahl button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.akzent === wahl.akzent || b.dataset.schrift === wahl.schrift)));
  };
  const leiste = document.querySelector<HTMLElement>('#wahl')!;
  document.querySelector('#wahl-akzent')!.innerHTML = AKZENTE.map(([n, f]) => `<button data-akzent="${n}" style="--farbe:${f}" aria-label="Akzent ${n}" title="${n}"></button>`).join('');
  document.querySelector('#wahl-schrift')!.innerHTML = SCHRIFTEN.map(([n, w]) => `<button data-schrift="${n}">${w}</button>`).join('');
  leiste.hidden = !par.has('wahl'); // Umschalter nur mit ?wahl
  leiste.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('button');
    if (!b) return;
    if (b.dataset.akzent) wahl.akzent = b.dataset.akzent;
    if (b.dataset.schrift) wahl.schrift = b.dataset.schrift;
    setze();
    par.set('akzent', wahl.akzent);
    par.set('schrift', wahl.schrift);
    history.replaceState(null, '', `${location.pathname}?${par}`);
    dispatchEvent(new Event('resize'));
  });
  setze();
}

/* ---------- Weiches Scrollen ---------- */
let lenis: Lenis | null = null;
if (!ruhig) {
  lenis = new Lenis({ lerp: 0.13 });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis!.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
}
document.addEventListener('click', (e) => {
  const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href^="#"]');
  if (!a) return;
  e.preventDefault();
  schliesseMenue();
  const ziel = a.getAttribute('href')!;
  const el = ziel.length > 1 ? document.querySelector<HTMLElement>(ziel) : null;
  const y = el ? el.getBoundingClientRect().top + scrollY - (el.id === 'titel' ? 0 : 52) : 0;
  if (lenis) lenis.scrollTo(y, { duration: 1.1 });
  else scrollTo({ top: y });
});

/* ---------- Band ---------- */
let rest = 41;
const bandText = BAND.map((t) => `<span>${t}</span>`).join('');
$('#band').innerHTML = bandText + bandText + bandText + bandText;
const zeigeRest = () => $$('[data-rest]').forEach((b) => (b.textContent = String(rest)));

/* ---------- Kopf ---------- */
const kopf = $('#kopf');
const kopfStand = () => kopf.classList.toggle('fest', scrollY > 30);
addEventListener('scroll', kopfStand, { passive: true });
kopfStand();

const menue = $('#menue');
const menueKnopf = $('#menue-auf');
function schliesseMenue() {
  menue.classList.remove('da');
  document.documentElement.classList.remove('gesperrt');
  menue.setAttribute('aria-hidden', 'true');
  menue.inert = true;
  menueKnopf.setAttribute('aria-expanded', 'false');
  if (!tasche.classList.contains('da')) lenis?.start();
}
menueKnopf.addEventListener('click', () => {
  if (menue.classList.contains('da')) return schliesseMenue();
  menue.classList.add('da');
  document.documentElement.classList.add('gesperrt');
  menue.setAttribute('aria-hidden', 'false');
  menue.inert = false;
  menueKnopf.setAttribute('aria-expanded', 'true');
  lenis?.stop();
});

/* ---------- Titel ---------- */
const bilderEl = $('#titel-bilder');
bilderEl.innerHTML = TITELBILDER.map(
  (b, i) =>
    `<div class="titel-bild${i ? '' : ' da'}"><picture><source media="(max-width: 500px)" srcset="/img/${b.bild}-ms.webp" /><source media="(max-width: 860px)" srcset="/img/${b.bild}-m.webp" /><img src="/img/${b.bild}.webp" alt="${b.text}" ${i ? 'loading="lazy"' : 'fetchpriority="high"'} /></picture></div>`,
).join('');
const takt = $('#titel-takt');
takt.innerHTML = TITELBILDER.map((_, i) => `<button aria-label="Bild ${i + 1}"><i></i></button>`).join('');
const bilder = $$('.titel-bild', bilderEl);
const takte = $$('button', takt);
let bildNr = 0;
let taktLauf: gsap.core.Tween | null = null;
function zeigeBild(n: number, sofort = false) {
  const alt = bilder[bildNr];
  bildNr = (n + bilder.length) % bilder.length;
  const neu = bilder[bildNr];
  takte.forEach((t, i) => {
    t.classList.toggle('voll', i < bildNr);
    gsap.set($('i', t), { clearProps: 'transform' });
  });
  if (neu !== alt) {
    bilder.forEach((b) => (b.style.zIndex = b === neu ? '2' : b === alt ? '1' : '0'));
    if (ruhig || sofort) {
      neu.classList.add('da');
      alt.classList.remove('da');
    } else {
      gsap.fromTo(neu, { clipPath: 'inset(0 0 0 100%)' }, { clipPath: 'inset(0 0 0 0%)', duration: 1.15, ease: 'power3.inOut', onComplete: () => { neu.classList.add('da'); alt.classList.remove('da'); gsap.set([neu, alt], { clearProps: 'clipPath' }); } });
      gsap.fromTo($('img', neu), { scale: 1.16 }, { scale: 1.02, duration: 2.2, ease: 'power2.out' });
    }
  }
  taktLauf?.kill();
  if (!ruhig) taktLauf = gsap.fromTo($('i', takte[bildNr]), { scaleX: 0 }, { scaleX: 1, duration: 6, ease: 'none', onComplete: () => zeigeBild(bildNr + 1) });
  else takte[bildNr].classList.add('voll');
}
takte.forEach((t, i) => t.addEventListener('click', () => zeigeBild(i)));
zeigeBild(0, true);

// Zuletzt verkauft
const ticker = $('#ticker');
let tickNr = 0;
function tick(erst = false) {
  const min = erst ? 4 : 1;
  const html = `<span>${innerWidth < 600 ? 'Verkauft' : 'Gerade verkauft'}: ${VERKAUFT[tickNr % VERKAUFT.length]}</span><em>vor ${min} Min</em>`;
  if (!erst) {
    rest = Math.max(12, rest - 1);
    zeigeRest();
  }
  tickNr++;
  if (ruhig || erst) return void (ticker.innerHTML = html);
  gsap.to(ticker, { opacity: 0, y: -6, duration: 0.3, onComplete: () => { ticker.innerHTML = html; gsap.fromTo(ticker, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.4 }); } });
}
tick(true);
zeigeRest();
if (!ruhig) setInterval(tick, 9000);

/* ---------- Drop: Raster, Größen, Maße ---------- */
const raster = $('#raster');
const massHtml = (t: Teil) =>
  `<div class="mass" aria-hidden="true"><i class="mb${t.breite.x1 - t.breite.x0 < 45 ? ' kurz' : ''}" style="--y:${t.breite.y}%;--x0:${t.breite.x0}%;--x1:${t.breite.x1}%"><b>${t.breite.wort} ${t.breite.cm} cm</b></i>${t.laenge ? `<i class="ml"><b>Länge ${t.laenge} cm</b></i>` : ''}</div>`;
raster.innerHTML = TEILE.map((t) => {
  const marker = t.alt ? `<span class="marke rot">−${Math.round((1 - t.preis / t.alt) * 100)} %</span>` : t.marker ? `<span class="marke">${t.marker}</span>` : '';
  const gr = t.groesse === 'ONE' ? 'One Size' : t.groesse;
  return `<article class="stueck" data-g="${t.groesse}" data-k="${t.kat}" data-id="${t.id}">
    <div class="kachel">
      ${marker}<span class="gr">${gr}</span>
      <div class="kachel-feld"><div class="teil" style="--ar:${t.ar.toFixed(4)}"><img src="/img/${t.bild}.webp" ${satz(t.bild, 900, 480, '(max-width: 860px) 34vw, 18vw')} alt="${t.bildtext}" loading="lazy" />${massHtml(t)}</div></div>
      <div class="unten"><button class="massknopf" aria-pressed="false" aria-label="Maße in Zentimetern zeigen">In cm</button><button class="halte" data-halte="${t.id}" aria-pressed="false" hidden>Reservieren</button><button class="dazu" data-dazu="${t.id}" aria-label="${t.marke} ${t.name} in die Tasche">In die Tasche</button></div>
    </div>
    <div class="info">
      <b>${t.marke}</b>
      <span class="preis" data-preis></span>
      <span class="name">${t.name}</span>
      <span class="zustand"><span>Gr. ${gr}</span>${t.zusatz ? `<span>${t.zusatz}</span>` : ''}<span>Zustand ${t.zustand}/10</span></span>
      <span class="sitz" data-sitz hidden></span>
      <span class="halt" data-halt hidden></span>
      <button class="halte halte-unten" data-halte="${t.id}" aria-pressed="false" hidden>Reservieren</button>
    </div>
  </article>`;
}).join('');
const stuecke = $$('.stueck', raster);

// Preis je Rang, verkaufte Teile und die Gold-Reservierung an der Kachel
function zeigePreise() {
  const halt = reserviert();
  stuecke.forEach((el) => {
    const t = TEILE.find((x) => x.id === el.dataset.id)!;
    const alt = rabatt() ? t.preis : t.alt;
    const feld = $('[data-preis]', el);
    const fort = istVerkauft(t.id);
    feld.className = `preis${alt && !fort ? ' runter' : ''}`;
    feld.innerHTML = fort ? 'Verkauft' : `${euro(preisFuer(t))}${alt ? `<s>${euro(alt)}</s>` : ''}${rabatt() ? `<em>${STUFEN[stufe()].name} −10 %</em>` : ''}`;
    const weg = istVerkauft(t.id);
    el.classList.toggle('verkauft', weg);
    $$('[data-halte]', el).forEach((knopf) => {
      knopf.hidden = stufe() !== 2 || weg || (halt !== null && halt !== t.id);
      knopf.textContent = halt === t.id ? 'Reserviert' : 'Reservieren';
      knopf.setAttribute('aria-pressed', String(halt === t.id));
    });
    const zeile = $('[data-halt]', el);
    zeile.hidden = halt !== t.id;
    zeile.textContent = 'Für dich reserviert bis Freitag, 18 Uhr';
  });
}
zeigePreise();

$$('.massknopf', raster).forEach((k) =>
  k.addEventListener('click', () => {
    const an = k.getAttribute('aria-pressed') !== 'true';
    k.setAttribute('aria-pressed', String(an));
    $('.mass', k.closest<HTMLElement>('.kachel')!).classList.toggle('an', an);
  }),
);

const wahl = $('#groessen');
const katWahl = $('#kat-wahl');
const stand = $('#drop-stand');
wahl.innerHTML = GROESSEN.map((g, i) => `<button data-g="${g.wert}" aria-pressed="${i === 0}">${g.wort}</button>`).join('');
katWahl.innerHTML = KATEGORIEN.map((k, i) => `<button data-k="${k}" aria-pressed="${i === 0}">${k}</button>`).join('');
let groesse = 'ALLE';
let kategorie = 'Alle';
function filtere(g: string, k = kategorie) {
  groesse = g;
  kategorie = k;
  $$('button', wahl).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.g === g)));
  $$('button', katWahl).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.k === k)));
  const vorher = ruhig ? null : Flip.getState(stuecke);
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
  const was = k === 'Alle' ? 'Teile' : k;
  if (g === 'ALLE' && k === 'Alle') stand.textContent = 'Die 8 neuesten von 64 Teilen. Die Maße liegen auf jedem Teil.';
  else if (n + eine === 0) stand.innerHTML = `Unter den neuesten Teilen ist dazu nichts mehr da. <a class="strich" href="#alarm">Alarm für Drop 15</a>`;
  else if (n === 0) stand.textContent = `In ${g} ist unter den neuesten Teilen nur One Size da.`;
  else stand.textContent = `${n} von 8${k === 'Alle' ? '' : `, ${was}`}${g === 'ALLE' ? '' : ` in ${g}`}${eine ? `, dazu ${eine} in One Size` : ''}. Gemessen, nicht geschätzt.`;
  setTimeout(() => ScrollTrigger.refresh(), 700);
}
wahl.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('button');
  if (b) filtere(b.dataset.g!);
});
katWahl.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('button');
  if (b) filtere(groesse, b.dataset.k!);
});
filtere('ALLE');

// Rasterdichte: groß oder klein, wie im Katalog von 6PM
$$('[data-dichte]').forEach((b) =>
  b.addEventListener('click', () => {
    const vorher = ruhig ? null : Flip.getState(stuecke);
    raster.classList.toggle('gross', b.dataset.dichte === 'gross');
    $$('[data-dichte]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    if (vorher) Flip.from(vorher, { duration: 0.55, ease: 'power3.inOut' });
    setTimeout(() => ScrollTrigger.refresh(), 700);
  }),
);

/* ---------- Mein Maß: Abgleich mit dem eigenen Lieblingsteil ---------- */
const MASS = 'tvm-mass';
const mmForm = $('#meinmass') as HTMLFormElement;
const mmAuf = $('#mm-auf');
const mmBrust = $('#mm-brust') as HTMLInputElement;
const mmBund = $('#mm-bund') as HTMLInputElement;
let meinMass: { brust?: number; bund?: number } = {};
try {
  meinMass = JSON.parse(localStorage.getItem(MASS) || '{}');
} catch {
  meinMass = {};
}
function sitzText(t: Teil): { text: string; klasse: string } | null {
  const mein = t.breite.wort.endsWith('Brust') ? meinMass.brust : t.breite.wort === 'Bund' ? meinMass.bund : undefined;
  if (!mein) return null;
  const d = t.breite.cm - mein;
  if (Math.abs(d) <= 1) return { text: 'Sitzt wie deins', klasse: 'gut' };
  const wort = `${t.marker === 'Bundle' ? 'Jacke ' : ''}${Math.abs(d)} cm ${d > 0 ? 'weiter' : 'enger'} als deins`;
  return { text: wort, klasse: Math.abs(d) <= 3 ? 'nah' : 'fern' };
}
function zeigeSitz() {
  let gut = 0;
  stuecke.forEach((el) => {
    const t = TEILE.find((x) => x.id === el.dataset.id)!;
    const s = sitzText(t);
    const z = $('[data-sitz]', el);
    z.hidden = !s;
    if (s) {
      z.textContent = s.text;
      z.className = `sitz ${s.klasse}`;
      if (s.klasse === 'gut') gut++;
    }
  });
  const hat = Boolean(meinMass.brust || meinMass.bund);
  mmAuf.textContent = hat ? 'Mein Maß ändern' : 'Mein Maß';
  mmAuf.classList.toggle('gesetzt', hat);
  if (hat && groesse === 'ALLE' && kategorie === 'Alle') stand.textContent = gut ? `${gut} ${gut === 1 ? 'Teil sitzt' : 'Teile sitzen'} wie dein Lieblingsteil. Der Rest steht mit Abstand dabei.` : 'Kein Teil sitzt genau wie deins. Der Abstand steht an jedem Teil.';
}
mmAuf.addEventListener('click', () => {
  const auf = mmForm.hidden;
  mmForm.hidden = !auf;
  mmAuf.setAttribute('aria-expanded', String(auf));
  if (auf) {
    mmBrust.value = meinMass.brust ? String(meinMass.brust) : '';
    mmBund.value = meinMass.bund ? String(meinMass.bund) : '';
    if (!ruhig) gsap.from(mmForm, { height: 0, opacity: 0, duration: 0.45, ease: 'power3.out', clearProps: 'height,opacity' });
    mmBrust.focus({ preventScroll: true });
  }
});
function speichereMass() {
  try {
    localStorage.setItem(MASS, JSON.stringify(meinMass));
  } catch {
    /* privater Modus: gilt nur für diese Sitzung */
  }
  filtere(groesse);
  zeigeSitz();
}
mmForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const zahl = (i: HTMLInputElement) => {
    const v = Math.round(Number(i.value));
    return v >= Number(i.min) && v <= Number(i.max) ? v : undefined;
  };
  meinMass = { brust: zahl(mmBrust), bund: zahl(mmBund) };
  speichereMass();
  mmForm.hidden = true;
  mmAuf.setAttribute('aria-expanded', 'false');
});
$('#mm-weg').addEventListener('click', () => {
  meinMass = {};
  mmBrust.value = mmBund.value = '';
  speichereMass();
});
zeigeSitz();

/* ---------- Tasche ---------- */
const tasche = $('#tasche');
const schleier = $('#schleier');
const SPEICHER = 'tvm-tasche';
let drin: string[] = [];
try {
  drin = (JSON.parse(localStorage.getItem(SPEICHER) || '[]') as string[]).filter((id) => TEILE.some((t) => t.id === id) && !istVerkauft(id));
} catch {
  drin = [];
}
let nachKauf: { kopf: string; text: string } | null = null;
function zeichneTasche() {
  const teile = drin.map((id) => TEILE.find((t) => t.id === id)!);
  const voll = teile.reduce((a, t) => a + t.preis, 0);
  const summe = Math.round(teile.reduce((a, t) => a + preisFuer(t), 0) * 100) / 100;
  $('#tasche-zahl').textContent = String(teile.length);
  $('#leiste-tasche').textContent = teile.length ? `${teile.length} · ${euro(summe)}` : 'Leer';
  $('#tasche-kopfzahl').textContent = String(teile.length);
  $('#tasche-summe').textContent = euro(summe);
  $('#tasche-liste').innerHTML = teile.length
    ? teile.map((t) => `<li><div class="bildchen"><img src="/img/${t.bild}-s.webp" alt="" /></div><div><b>${t.marke}</b><span>${t.name}</span><span>Gr. ${t.groesse === 'ONE' ? 'One Size' : t.groesse}, Einzelstück</span><button class="weg" data-weg="${t.id}">Entfernen</button></div><span class="p">${euro(t.preis)}</span></li>`).join('')
    : nachKauf
      ? `<li class="tasche-leer nach-kauf" style="display:block"><b class="titelzeile">${nachKauf.kopf}</b><span>${nachKauf.text}</span></li>`
      : '<li class="tasche-leer" style="display:block">Noch leer. Jedes Teil gibt es einmal, also nicht zu lange warten.</li>';
  const fehlt = Math.max(0, FREI_AB - summe);
  $('#frei-text').textContent = fehlt ? `Noch ${euro(fehlt)} bis zum kostenlosen Versand` : 'Versand ist kostenlos';
  $('#frei-balken').style.width = `${Math.min(100, (summe / FREI_AB) * 100)}%`;
  const nachlass = $('#tasche-rabatt');
  nachlass.hidden = !rabatt() || !teile.length;
  nachlass.innerHTML = `<span>${STUFEN[stufe()].name}: 10 % auf alles</span><b>−${euro(Math.round((voll - summe) * 100) / 100)}</b>`;
  ($('#kasse') as HTMLButtonElement).disabled = !teile.length;
  $$<HTMLButtonElement>('[data-dazu]').forEach((b) => {
    const ist = drin.includes(b.dataset.dazu!);
    const weg = istVerkauft(b.dataset.dazu!);
    b.disabled = ist || weg;
    b.classList.toggle('weg', weg);
    b.textContent = weg ? 'Verkauft' : ist ? 'In der Tasche' : 'In die Tasche';
  });
  try {
    localStorage.setItem(SPEICHER, JSON.stringify(drin));
  } catch {
    /* privater Modus: Tasche lebt nur in dieser Sitzung */
  }
}
function oeffneTasche(auf: boolean) {
  tasche.classList.toggle('da', auf);
  tasche.setAttribute('aria-hidden', String(!auf));
  tasche.inert = !auf;
  document.documentElement.classList.toggle('gesperrt', auf);
  if (auf) {
    schleier.hidden = false;
    requestAnimationFrame(() => schleier.classList.add('da'));
    lenis?.stop();
    $('#tasche-zu').focus({ preventScroll: true });
  } else {
    schleier.classList.remove('da');
    setTimeout(() => (schleier.hidden = true), 350);
    lenis?.start();
  }
}
document.addEventListener('click', (e) => {
  const z = e.target as HTMLElement;
  const dazu = z.closest<HTMLElement>('[data-dazu]');
  const halte = z.closest<HTMLElement>('[data-halte]');
  if (halte) reserviere(reserviert() === halte.dataset.halte ? null : halte.dataset.halte!);
  if (dazu && !drin.includes(dazu.dataset.dazu!) && !istVerkauft(dazu.dataset.dazu!)) {
    kasseGeklickt = false;
    nachKauf = null;
    drin.push(dazu.dataset.dazu!);
    zeichneTasche();
    const k = $('#tasche-auf');
    k.classList.remove('ruck');
    void k.offsetWidth;
    k.classList.add('ruck');
    setTimeout(() => oeffneTasche(true), 260);
  }
  const weg = z.closest<HTMLElement>('[data-weg]');
  if (weg) {
    drin = drin.filter((id) => id !== weg.dataset.weg);
    zeichneTasche();
  }
});
$('#tasche-auf').addEventListener('click', () => oeffneTasche(true));
$('#leiste-tasche-auf').addEventListener('click', () => oeffneTasche(true));
$('#tasche-zu').addEventListener('click', () => oeffneTasche(false));
schleier.addEventListener('click', () => oeffneTasche(false));
let kasseGeklickt = false;
$('#kasse').addEventListener('click', () => {
  if (!drin.length) return;
  // Entwurf: Die Kasse ist nicht angeschlossen. Der Klick zählt als Kauf, damit der Rang sichtbar mitläuft.
  kasseGeklickt = true;
  const vorher = stufe();
  const gekauft = drin;
  drin = [];
  const stufeVorher = stufe();
  const zahl = anzahlKaeufe() + 1;
  const neu = zahl >= STUFEN[2].ab ? 2 : zahl >= STUFEN[1].ab ? 1 : 0;
  nachKauf =
    neu > stufeVorher
      ? { kopf: `Du bist jetzt ${STUFEN[neu].name}.`, text: `${STUFEN[neu].vorteile.join('. ')}. Gilt ab sofort und ist an jedem Teil schon eingerechnet.` }
      : { kopf: `Kauf ${zahl} gezählt.`, text: neu === 2 ? 'Du bist Gold. Höher geht es nicht.' : `Noch ${STUFEN[neu + 1].ab - zahl} bis ${STUFEN[neu + 1].name}.` };
  kaufe(gekauft);
  const n = anzahlKaeufe();
  $('#tasche-hinweis').textContent = `Entwurf: Die Kasse ist noch nicht angeschlossen, der Kauf wurde nur gezählt. Du hast jetzt ${n} ${n === 1 ? 'Kauf' : 'Käufe'}${stufe() > vorher ? ` und bist ${STUFEN[stufe()].name}` : ''}.`;
});
let reserviertBis = 0;
setInterval(() => {
  if (kasseGeklickt) return;
  const h = $('#tasche-hinweis');
  if (!drin.length) {
    reserviertBis = 0;
    h.textContent = 'In der Tasche bleibt jedes Teil 15 Minuten für dich gesperrt.';
    return;
  }
  if (!reserviertBis) reserviertBis = Date.now() + 15 * 60 * 1000;
  const s = Math.max(0, Math.round((reserviertBis - Date.now()) / 1000));
  h.textContent = s ? `In der Tasche gesperrt: noch ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} Minuten` : 'Die 15 Minuten sind um. Die Teile sind wieder frei.';
}, 1000);
addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  oeffneTasche(false);
  schliesseMenue();
});
zeichneTasche();

/* ---------- Kategorien ---------- */
$('#kats').innerHTML = KATS.map(
  (k) => `<a class="kat" href="#drop"><img src="/img/${k.bild}.webp" ${satz(k.bild, 1000, 600, '(max-width: 860px) 50vw, 25vw')} alt="${k.text}" loading="lazy" /><div class="kat-schrift"><b class="titelzeile">${k.wort}</b><span>${k.zahl} Teile</span></div></a>`,
).join('');

$('#marken').innerHTML = MARKEN.map(([name, zahl]) => `<a href="#drop">${name}<sup>${zahl}</sup></a>`).join(' ');

/* ---------- Geprüft: Punkte und Linien ---------- */
const buehne = $('#buehne');
const pruefTeil = $('#pruef-teil');
const linien = document.querySelector<SVGSVGElement>('#pruef-linien')!;
PRUEFPUNKTE.forEach((p, i) => {
  $('#pruef-liste').insertAdjacentHTML('beforeend', `<li data-p="${i}"><img class="nah" src="/img/${p.bild}.webp" width="280" height="280" alt="Nahaufnahme ${p.wort}" loading="lazy" /><div><b><i>${i + 1}</i>${p.wort}</b><span>${p.satz}</span></div></li>`);
  pruefTeil.insertAdjacentHTML('beforeend', `<i class="pruef-nr" style="left:${p.x}%;top:${p.y}%">${i + 1}</i>`);
});
function zeichneLinien() {
  if (innerWidth <= 860) return void (linien.innerHTML = '');
  const b = buehne.getBoundingClientRect();
  const t = pruefTeil.getBoundingClientRect();
  linien.setAttribute('viewBox', `0 0 ${b.width} ${b.height}`);
  linien.innerHTML = PRUEFPUNKTE.map((p, i) => {
    const li = $(`[data-p="${i}"] .nah`, buehne).getBoundingClientRect();
    const px = t.left - b.left + (t.width * p.x) / 100;
    const py = t.top - b.top + (t.height * p.y) / 100;
    const ex = li.left - b.left - 14;
    const ey = li.top - b.top + li.height / 2;
    const kx = Math.min(px + Math.abs(ey - py), ex - 24);
    return `<path pathLength="1" d="M${px.toFixed(1)} ${py.toFixed(1)} L${kx.toFixed(1)} ${ey.toFixed(1)} L${ex.toFixed(1)} ${ey.toFixed(1)}" /><rect x="${(px - 3.5).toFixed(1)}" y="${(py - 3.5).toFixed(1)}" width="7" height="7" />`;
  }).join('');
  if (!ruhig) {
    gsap.set($$('path', linien as unknown as HTMLElement), { strokeDasharray: 1, strokeDashoffset: 1 });
    linienLauf?.scrollTrigger?.kill();
    linienLauf?.kill();
    linienLauf = gsap.to($$('path', linien as unknown as HTMLElement), { strokeDashoffset: 0, stagger: 0.12, ease: 'none', scrollTrigger: { trigger: buehne, start: 'top 75%', end: 'center 55%', scrub: 0.6 } });
  }
}
let linienLauf: gsap.core.Tween | null = null;

/* ---------- Stimmen: ziehen ---------- */
const zug = $('#zug');
zug.innerHTML = STIMMEN.map(
  (s) => `<figure class="stimme" style="margin:0"><img src="/img/${s.bild}.webp" ${satz(s.bild, 600, 440, '(max-width: 860px) 36vw, 22vw')} alt="Kundenfoto von ${s.wer}" loading="lazy" draggable="false" /><div><span class="sterne" aria-label="${s.sterne} von 5 Sternen">${'★'.repeat(s.sterne)}<i>${'★'.repeat(5 - s.sterne)}</i></span><blockquote>${s.satz}</blockquote><cite>${s.wer}<span>${s.teil}</span><span>Gekauft am ${s.wann}</span></cite></div></figure>`,
).join('');
if (maus) {
  const zeiger = $('#zeiger');
  const zx = gsap.quickTo(zeiger, 'x', { duration: 0.25, ease: 'power3' });
  const zy = gsap.quickTo(zeiger, 'y', { duration: 0.25, ease: 'power3' });
  let unten = false;
  let lx = 0;
  let v = 0;
  let schwung = 0;
  zug.addEventListener('pointerenter', (e) => { gsap.set(zeiger, { x: e.clientX, y: e.clientY }); zeiger.classList.add('da'); });
  zug.addEventListener('pointerleave', () => zeiger.classList.remove('da'));
  zug.addEventListener('pointerdown', (e) => { unten = true; lx = e.clientX; v = 0; cancelAnimationFrame(schwung); zug.classList.add('zieht'); zug.setPointerCapture(e.pointerId); });
  zug.addEventListener('pointermove', (e) => {
    zx(e.clientX);
    zy(e.clientY);
    if (!unten) return;
    v = e.clientX - lx;
    lx = e.clientX;
    zug.scrollLeft -= v;
  });
  const los = () => {
    if (!unten) return;
    unten = false;
    zug.classList.remove('zieht');
    const roll = () => {
      v *= 0.94;
      zug.scrollLeft -= v;
      if (Math.abs(v) > 0.4) schwung = requestAnimationFrame(roll);
    };
    roll();
  };
  zug.addEventListener('pointerup', los);
  zug.addEventListener('pointercancel', los);
}

const schieb = (r: number) => zug.scrollBy({ left: r * Math.min(innerWidth * 0.7, 700), behavior: ruhig ? 'auto' : 'smooth' });
const zugStand = () => {
  ($('#zug-zurueck') as HTMLButtonElement).disabled = zug.scrollLeft < 8;
  ($('#zug-weiter') as HTMLButtonElement).disabled = zug.scrollLeft > zug.scrollWidth - zug.clientWidth - 8;
};
zug.addEventListener('scroll', zugStand, { passive: true });
zugStand();
$('#zug-zurueck').addEventListener('click', () => schieb(-1));
$('#zug-weiter').addEventListener('click', () => schieb(1));

/* ---------- Feed ---------- */
const feedHtml = FEED.map((f) => `<img src="/img/${f}.webp" ${satz(f, 720, 320, '(max-width: 860px) 25vw, 12.5vw')} alt="" loading="lazy" />`).join('');
$('#feed').innerHTML = feedHtml;

/* ---------- Uhr bis Freitag 18 Uhr ---------- */
function naechsterDrop() {
  const d = new Date();
  const ziel = new Date(d);
  ziel.setDate(d.getDate() + ((5 - d.getDay() + 7) % 7));
  ziel.setHours(18, 0, 0, 0);
  if (ziel <= d) ziel.setDate(ziel.getDate() + 7);
  return ziel.getTime();
}
const dropZeit = naechsterDrop();
// Gold kommt 24 Stunden früher rein
const zielZeit = () => dropZeit - (stufe() === 2 ? 24 * 3600 * 1000 : 0);
const uhrFelder = $$('#uhr b');
const mailTag = () => (stufe() === 2 ? 'Donnerstag' : 'Freitag');
function zeigeAlarm() {
  const gold = stufe() === 2;
  $('#alarm-h').textContent = gold ? 'Drop 15 öffnet für dich in' : 'Drop 15 startet in';
  $('#alarm-wann').textContent = `${new Date(zielZeit()).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}, 18 Uhr${gold ? '. Gold: 24 Stunden vor allen anderen.' : ''}`;
  const h = $('#alarm-hinweis');
  if (!h.classList.contains('ok') && !h.classList.contains('fehler')) h.textContent = `Eine Mail am ${mailTag()} um 17:45, sonst nichts. Abmelden mit einem Klick. Deine Adresse geben wir nicht weiter.`;
}
zeigeAlarm();
function uhr() {
  const s = Math.max(0, Math.floor((zielZeit() - Date.now()) / 1000));
  const kurz = s >= 86400 ? `${Math.floor(s / 86400)} T ${Math.floor(s / 3600) % 24} Std` : `${Math.floor(s / 3600)} Std ${Math.floor(s / 60) % 60} Min`;
  const lu = $('#leiste-uhr');
  if (lu.textContent !== kurz) lu.textContent = kurz;
  [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60].forEach((w, i) => {
    const txt = String(w).padStart(2, '0');
    if (uhrFelder[i].textContent !== txt) uhrFelder[i].textContent = txt;
  });
}
uhr();
setInterval(uhr, 1000);

const form = $('#alarm-form') as HTMLFormElement;
const hinweis = $('#alarm-hinweis');
form.addEventListener('submit', (e) => {
  e.preventDefault();
  const mail = ($('#mail') as HTMLInputElement).value.trim();
  const ok = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(mail);
  hinweis.className = `alarm-hinweis ${ok ? 'ok' : 'fehler'}`;
  hinweis.textContent = ok ? `Steht. ${mailTag()} um 17:45 hast du Post. (Entwurf: es wird nichts gesendet.)` : 'Die Adresse stimmt so nicht. Schau noch mal drüber.';
  if (ok) form.reset();
});

/* ---------- Fragen ---------- */
$('#fragen-liste').innerHTML = FRAGEN.map(
  (q, i) => `<div class="frage"><button aria-expanded="${i === 0}" aria-controls="a${i}">${q.f}<i></i></button><div class="frage-antwort" id="a${i}"><div><p>${q.a}</p></div></div></div>`,
).join('');
$('#fragen-liste').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('button');
  if (!b) return;
  const auf = b.getAttribute('aria-expanded') !== 'true';
  $$('button', $('#fragen-liste')).forEach((x) => x.setAttribute('aria-expanded', 'false'));
  b.setAttribute('aria-expanded', String(auf));
  setTimeout(() => ScrollTrigger.refresh(), 400);
});

/* ---------- Rang: Bronze, Silber, Gold ---------- */
initRang(TEILE, ruhig);
aufAenderung(() => {
  zeigePreise();
  zeichneTasche();
  zeigeAlarm();
  uhr();
});

/* ---------- Auftritt ---------- */
function auftritt() {
  zeichneLinien();
  if (ruhig) return;
  gsap.from('.titel .zeile > span', { yPercent: 112, duration: 1.1, ease: 'power4.out', stagger: 0.09, delay: 0.1 });
  gsap.from('.titel .knopf, .titel-fuss', { opacity: 0, y: 14, duration: 0.7, ease: 'power2.out', stagger: 0.08, delay: 0.55 });
  gsap.from('.titel-bild.da img', { scale: 1.14, duration: 2.4, ease: 'power2.out' });
  ScrollTrigger.batch('.stueck', { start: 'top 92%', once: true, onEnter: (els) => gsap.from(els, { y: 46, opacity: 0, duration: 0.8, ease: 'power3.out', stagger: 0.06, clearProps: 'transform,opacity' }) });
  ScrollTrigger.batch('.kat', { start: 'top 90%', once: true, onEnter: (els) => gsap.from(els, { clipPath: 'inset(100% 0 0 0)', duration: 1, ease: 'power3.inOut', stagger: 0.08, clearProps: 'clipPath' }) });
  ScrollTrigger.batch('.pruef-liste li', { start: 'top 82%', once: true, onEnter: (els) => gsap.from(els, { opacity: 0, y: 18, duration: 0.6, stagger: 0.1, clearProps: 'transform,opacity' }) });
  ScrollTrigger.create({ trigger: buehne, start: 'top 55%', once: true, onEnter: () => $('.mass', pruefTeil).classList.add('an') });
  $('.mass', pruefTeil).classList.remove('an');
  ScrollTrigger.batch('.stimme', { start: 'top 92%', once: true, onEnter: (els) => gsap.from(els, { x: 60, opacity: 0, duration: 0.8, ease: 'power3.out', stagger: 0.07, clearProps: 'transform,opacity' }) });
  gsap.from('.fuss-wort', { yPercent: 40, scrollTrigger: { trigger: '.fuss', start: 'top bottom', end: 'bottom bottom', scrub: 0.5 } });
}
let warte = 0;
addEventListener('resize', () => {
  clearTimeout(warte);
  warte = window.setTimeout(() => { zeichneLinien(); ScrollTrigger.refresh(); }, 180);
});
(document.fonts?.ready ?? Promise.resolve()).then(() => requestAnimationFrame(auftritt));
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
    const y = zielEl.getBoundingClientRect().top + scrollY - 52;
    if (lenis) lenis.scrollTo(y, { immediate: true });
    else scrollTo({ top: y });
    if (rest > 0) setTimeout(() => setze(rest - 1), 450);
  };
  setze(6);
});
