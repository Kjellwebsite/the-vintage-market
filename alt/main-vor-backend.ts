import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Flip } from 'gsap/Flip';
import Lenis from 'lenis';
import { anzahlKaeufe, aufAenderung, initRang, istVerkauft, kaufe, preisFuer, rabatt, reserviere, reserviert, STUFEN, stufe } from './rang';
import { starteSzene } from './rangszene';
import { BAND, BILDER, FRAGEN, FREI_AB, GROESSEN, KATEGORIEN, KATS, MARKEN, PRUEFPUNKTE, TEILE, type Teil } from './data';

gsap.registerPlugin(ScrollTrigger, Flip);

const $ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<T>(s)!;
const $$ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll<T>(s)];
const par = new URLSearchParams(location.search);
const ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches || par.has('ruhe');
document.documentElement.classList.toggle('ruhe', ruhig);
const euro = (n: number) => `${n.toLocaleString('de-DE', n % 1 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : {})} €`;
// Freisteller mit kleiner Fassung fürs Handy: der Browser wählt nach Breite
function bild(name: string, sizes: string, alt: string) {
  const { b, h } = BILDER[name];
  const klein = Math.round((520 * b) / Math.max(b, h));
  return `<img src="/img/k/${name}.webp" srcset="/img/k/${name}-s.webp ${klein}w, /img/k/${name}.webp ${b}w" sizes="${sizes}" width="${b}" height="${h}" alt="${alt}" loading="lazy" decoding="async" />`;
}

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
document.addEventListener('click', (e) => {
  const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href^="#"]');
  if (!a) return;
  e.preventDefault();
  schliesseMenue();
  const ziel = a.getAttribute('href')!;
  const el = ziel.length > 1 ? document.querySelector<HTMLElement>(ziel) : null;
  springe(el ? zielLage(el) : 0);
});

/* ---------- Band ---------- */
{
  const text = BAND.map((b) => `<span>${b}</span>`).join('');
  $('#band').innerHTML = text + text + text + text;
}

/* ---------- Kopf, Menü, Unterleiste ---------- */
const kopf = $('#kopf');
const leiste = $('#unterleiste');
const beimScrollen = () => {
  kopf.classList.toggle('fest', scrollY > 30);
  leiste.classList.toggle('da', scrollY > innerHeight * 0.55);
};
addEventListener('scroll', beimScrollen, { passive: true });
beimScrollen();

const menue = $('#menue');
const menueKnopf = $('#menue-auf');
function schliesseMenue() {
  if (!menue.classList.contains('da')) return;
  menue.classList.remove('da');
  document.documentElement.classList.remove('gesperrt');
  menue.setAttribute('aria-hidden', 'true');
  menue.inert = true;
  menueKnopf.setAttribute('aria-expanded', 'false');
  kopf.classList.toggle('fest', scrollY > 30);
  if (!tasche.classList.contains('da')) lenis?.start();
}
menueKnopf.addEventListener('click', () => {
  if (menue.classList.contains('da')) return schliesseMenue();
  menue.classList.add('da');
  kopf.classList.add('fest'); // über dem weißen Menü steht der Kopf schwarz
  document.documentElement.classList.add('gesperrt');
  menue.setAttribute('aria-hidden', 'false');
  menue.inert = false;
  menueKnopf.setAttribute('aria-expanded', 'true');
  lenis?.stop();
});

/* ---------- Titel: Der Film startet erst nach dem Laden, bis dahin trägt das Standbild ---------- */
{
  const film = $<HTMLVideoElement>('#titel-video');
  const sparsam = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
  if (!ruhig && !sparsam) {
    const starte = () => {
      film.src = innerWidth <= 760 ? film.dataset.m! : film.dataset.d!;
      film.play().catch(() => {});
      new IntersectionObserver(([e]) => (e.isIntersecting ? film.play().catch(() => {}) : film.pause())).observe(film);
    };
    if (document.readyState === 'complete') setTimeout(starte, 300);
    else addEventListener('load', () => setTimeout(starte, 300), { once: true });
  }
}
// Bewegte Hintergründe ruhen, solange sie nicht zu sehen sind
{
  const io = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle('aus', !e.isIntersecting)));
  $$('.schein').forEach((el) => io.observe(el));
}

$('#marken').innerHTML = MARKEN.map((m) => `<span>${m}</span>`).join('');

// Wortmarke randlos: Schriftgröße so setzen, dass die längste Zeile genau die Spalte füllt
const wortmarke = $('#wortmarke');
function passeWortmarke() {
  const h1 = wortmarke.parentElement!;
  const jetzt = parseFloat(getComputedStyle(h1).fontSize);
  const breit = wortmarke.getBoundingClientRect().width;
  if (!breit) return;
  const px = `${((jetzt * h1.clientWidth) / breit).toFixed(2)}px`;
  document.documentElement.style.setProperty('--h1', px);
  document.documentElement.style.setProperty('--h1h', px);
}

/* ---------- Drop: Raster, Größen, Maße ---------- */
const raster = $('#raster');
const massHtml = (t: Teil) =>
  `<div class="mass" aria-hidden="true"><i class="mb" style="--y:${t.breite.y}%;--x0:${t.breite.x0}%;--x1:${t.breite.x1}%;--w:${t.breite.w ?? 0}deg"><b>${t.breite.wort} ${t.breite.cm} cm</b></i>${t.laenge ? `<span class="ml">Länge ${t.laenge} cm</span>` : ''}</div>`;
raster.innerHTML = TEILE.map((t) => {
  const marker = t.alt ? `<span class="marker farbe">−${Math.round((1 - t.preis / t.alt) * 100)} %</span>` : t.marker ? `<span class="marker">${t.marker}</span>` : '';
  const gr = t.groesse === 'ONE' ? 'One Size' : t.groesse;
  const { b, h } = BILDER[t.bild];
  return `<article class="stueck zeig" data-g="${t.groesse}" data-k="${t.kat}" data-id="${t.id}">
    <div class="kachel">
      ${marker}<span class="gr">${gr}</span>
      <div class="teil" style="--ar:${(b / h).toFixed(4)}">${bild(t.bild, '(max-width: 760px) 30vw, 26vw', t.bildtext)}${massHtml(t)}</div>
    </div>
    <div class="info">
      <b>${t.marke}</b>
      <span class="name">${t.name}</span>
      <span class="preis" data-preis></span>
      <span class="zustand"><span>${t.groesse === 'ONE' ? gr : `Gr. ${gr}`}</span><span>Zustand ${t.zustand}/10</span></span>
      <span class="sitz" data-sitz hidden></span>
      <span class="halt" data-halt hidden></span>
      <button class="halte" data-halte="${t.id}" aria-pressed="false" hidden>Reservieren</button>
    </div>
    <div class="griffe"><button class="massknopf" aria-pressed="false" aria-label="Maße von ${t.marke} ${t.name} in Zentimetern zeigen"><span class="lang">In </span>cm</button><button class="dazu" data-dazu="${t.id}" aria-label="${t.marke} ${t.name} in die Tasche">In die Tasche</button></div>
  </article>`;
}).join('');
// Letzte Kachel: der Rang, dort wo der Preis verglichen wird
raster.insertAdjacentHTML(
  'beforeend',
  `<a class="werbung zeig" href="#rang"><div class="ringe" aria-hidden="true">${['gold', 'silber', 'bronze'].map((m) => `<div class="reif ${m}" style="--p:1"><div class="metall"></div></div>`).join('')}</div><div><p class="gross">Ab 2 Käufen 10&nbsp;% auf alles</p><p>Bronze, Silber, Gold: Dein Rang steigt von selbst mit jedem Kauf.</p><span class="klein">So funktioniert es</span></div></a>`,
);
const stuecke = $$('.stueck', raster);

// Preis je Rang, verkaufte Teile und die Gold-Reservierung
function zeigePreise() {
  const halt = reserviert();
  stuecke.forEach((el) => {
    const t = TEILE.find((x) => x.id === el.dataset.id)!;
    const alt = rabatt() ? t.preis : t.alt;
    const fort = istVerkauft(t.id);
    $('[data-preis]', el).innerHTML = fort ? 'Verkauft' : `${euro(preisFuer(t))}${alt ? `<s>${euro(alt)}</s>` : ''}${rabatt() ? `<em>${STUFEN[stufe()].name} −10 %</em>` : ''}`;
    el.classList.toggle('verkauft', fort);
    const knopf = $('[data-halte]', el);
    knopf.hidden = stufe() !== 2 || fort || (halt !== null && halt !== t.id);
    knopf.textContent = halt === t.id ? 'Reserviert' : 'Reservieren';
    knopf.setAttribute('aria-pressed', String(halt === t.id));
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
    $('.mass', k.closest<HTMLElement>('.stueck')!).classList.toggle('an', an);
  }),
);

const wahl = $('#groessen');
const katWahl = $('#kat-wahl');
const stand = $('#drop-stand');
const GLEITER = '<i class="gleiter" aria-hidden="true"></i>';
wahl.innerHTML = GLEITER + GROESSEN.map((g, i) => `<button data-g="${g.wert}" aria-pressed="${i === 0}">${g.wort}</button>`).join('');
katWahl.innerHTML = GLEITER + KATEGORIEN.map((k, i) => `<button data-k="${k}" aria-pressed="${i === 0}">${k}</button>`).join('');
let groesse = 'ALLE';
let kategorie = 'Alle';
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
const ALLE_TEXT = `Die ${TEILE.length} neuesten von 64 Teilen. Jedes gibt es einmal.`;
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
  if (g === 'ALLE' && k === 'Alle') stand.textContent = ALLE_TEXT;
  else if (n + eine === 0) stand.innerHTML = `Dazu ist unter den neuesten Teilen nichts mehr da. <a href="#alarm">Alarm für Drop 15</a>`;
  else if (n === 0) stand.textContent = `In ${g} ist unter den neuesten Teilen nur One Size da.`;
  else stand.textContent = `${n} von ${TEILE.length}${k === 'Alle' ? '' : `, ${k}`}${g === 'ALLE' ? '' : ` in ${g}`}${eine ? `, dazu ${eine} in One Size` : ''}. Gemessen, nicht geschätzt.`;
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
filtere('ALLE', 'Alle', false);

/* ---------- Kategorien: Foto wählt den Filter ---------- */
$('#kats').innerHTML = KATS.map((k) => {
  const n = TEILE.filter((x) => x.kat === k.kat).length;
  return `<a class="kat zeig" href="#drop" data-kat="${k.kat}"><img src="/img/${k.bild}.webp" srcset="/img/${k.bild}-s.webp 480w, /img/${k.bild}.webp 900w" sizes="(max-width: 760px) 66vw, 31vw" width="900" height="1200" alt="${k.text}" loading="lazy" decoding="async" /><span class="kat-schrift"><b class="gross">${k.wort}</b><span class="klein">${n} ${n === 1 ? 'Teil' : 'Teile'} im Drop</span></span></a>`;
}).join('');
$('#kats').addEventListener('click', (e) => {
  const a = (e.target as HTMLElement).closest<HTMLElement>('[data-kat]');
  if (a) filtere('ALLE', a.dataset.kat!);
});

/* ---------- Mein Maß: Abgleich mit dem eigenen Lieblingsteil ---------- */
const MASS = 'tvm-mass';
const mmForm = $<HTMLFormElement>('#meinmass');
const mmAuf = $('#mm-auf');
const mmBrust = $<HTMLInputElement>('#mm-brust');
let meinMass: { brust?: number } = {};
try {
  meinMass = JSON.parse(localStorage.getItem(MASS) || '{}');
} catch {
  meinMass = {};
}
function sitzText(t: Teil): { text: string; klasse: string } | null {
  if (!meinMass.brust || !t.breite.wort.endsWith('Brust')) return null;
  const d = t.breite.cm - meinMass.brust;
  if (Math.abs(d) <= 1) return { text: 'Sitzt wie deins', klasse: 'gut' };
  return { text: `${Math.abs(d)} cm ${d > 0 ? 'weiter' : 'enger'} als deins`, klasse: Math.abs(d) <= 3 ? 'nah' : 'fern' };
}
function zeigeSitz() {
  let gut = 0;
  stuecke.forEach((el) => {
    const s = sitzText(TEILE.find((x) => x.id === el.dataset.id)!);
    const z = $('[data-sitz]', el);
    z.hidden = !s;
    if (s) {
      z.textContent = s.text;
      z.className = `sitz ${s.klasse}`;
      if (s.klasse === 'gut') gut++;
    }
  });
  const hat = Boolean(meinMass.brust);
  mmAuf.textContent = hat ? `Mein Maß: ${meinMass.brust} cm` : 'Mein Maß';
  mmAuf.classList.toggle('gesetzt', hat);
  if (hat && groesse === 'ALLE' && kategorie === 'Alle') stand.textContent = gut ? `${gut} ${gut === 1 ? 'Teil sitzt' : 'Teile sitzen'} wie dein Lieblingsteil. Der Abstand steht an jedem Teil.` : 'Kein Teil sitzt genau wie deins. Der Abstand steht an jedem Teil.';
}
mmAuf.addEventListener('click', () => {
  const auf = mmForm.hidden;
  mmForm.hidden = !auf;
  mmAuf.setAttribute('aria-expanded', String(auf));
  if (!auf) return;
  mmBrust.value = meinMass.brust ? String(meinMass.brust) : '';
  if (!ruhig) gsap.from(mmForm, { height: 0, opacity: 0, paddingTop: 0, paddingBottom: 0, duration: 0.45, ease: 'power3.out', clearProps: 'height,opacity,paddingTop,paddingBottom' });
  mmBrust.focus({ preventScroll: true });
});
function speichereMass() {
  try {
    localStorage.setItem(MASS, JSON.stringify(meinMass));
  } catch {
    /* privater Modus: gilt nur für diese Sitzung */
  }
  filtere(groesse, kategorie, false);
  zeigeSitz();
}
mmForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const v = Math.round(Number(mmBrust.value));
  meinMass = v >= Number(mmBrust.min) && v <= Number(mmBrust.max) ? { brust: v } : {};
  speichereMass();
  mmForm.hidden = true;
  mmAuf.setAttribute('aria-expanded', 'false');
});
$('#mm-weg').addEventListener('click', () => {
  meinMass = {};
  mmBrust.value = '';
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
    ? teile.map((t) => `<li><div class="bildchen"><img src="/img/k/${t.bild}-s.webp" alt="" /></div><div><b>${t.marke}</b><span>${t.name}</span><span>Gr. ${t.groesse === 'ONE' ? 'One Size' : t.groesse}, Einzelstück</span><button class="weg" data-weg="${t.id}">Entfernen</button></div><span class="p">${euro(t.preis)}</span></li>`).join('')
    : nachKauf
      ? `<li class="tasche-leer"><b>${nachKauf.kopf}</b><span>${nachKauf.text}</span></li>`
      : '<li class="tasche-leer">Noch leer. Jedes Teil gibt es einmal, also nicht zu lange warten.</li>';
  const fehlt = Math.max(0, FREI_AB - summe);
  $('#frei-text').textContent = fehlt ? `Noch ${euro(fehlt)} bis zum kostenlosen Versand` : 'Versand ist kostenlos';
  $('#frei-balken').style.width = `${Math.min(100, (summe / FREI_AB) * 100)}%`;
  const nachlass = $('#tasche-rabatt');
  nachlass.hidden = !rabatt() || !teile.length;
  nachlass.innerHTML = `<span>${STUFEN[stufe()].name}: 10 % auf alles</span><b>−${euro(Math.round((voll - summe) * 100) / 100)}</b>`;
  $<HTMLButtonElement>('#kasse').disabled = !teile.length;
  $$<HTMLButtonElement>('[data-dazu]').forEach((b) => {
    const ist = drin.includes(b.dataset.dazu!);
    const weg = istVerkauft(b.dataset.dazu!);
    b.disabled = ist || weg;
    b.textContent = weg ? 'Verkauft' : ist ? 'In der Tasche' : 'In die Tasche';
  });
  try {
    localStorage.setItem(SPEICHER, JSON.stringify(drin));
  } catch {
    /* privater Modus: Tasche lebt nur in dieser Sitzung */
  }
}
function oeffneTasche(auf: boolean) {
  if (auf === tasche.classList.contains('da')) return;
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
let kasseGeklickt = false;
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
$('#kasse').addEventListener('click', () => {
  if (!drin.length) return;
  // Entwurf: Die Kasse ist nicht angeschlossen. Der Klick zählt als Kauf, damit der Rang sichtbar mitläuft.
  kasseGeklickt = true;
  const vorher = stufe();
  const gekauft = drin;
  drin = [];
  const zahl = anzahlKaeufe() + 1;
  const neu = zahl >= STUFEN[2].ab ? 2 : zahl >= STUFEN[1].ab ? 1 : 0;
  nachKauf =
    neu > vorher
      ? { kopf: `Du bist jetzt ${STUFEN[neu].name}.`, text: `${STUFEN[neu].vorteile.join('. ')}. Gilt ab sofort und ist an jedem Teil schon eingerechnet.` }
      : { kopf: `Kauf ${zahl} gezählt.`, text: neu === 2 ? 'Du bist Gold. Höher geht es nicht.' : `Noch ${STUFEN[neu + 1].ab - zahl} bis ${STUFEN[neu + 1].name}.` };
  kaufe(gekauft);
  $('#tasche-hinweis').textContent = `Entwurf: Die Kasse ist noch nicht angeschlossen, der Kauf wurde nur gezählt. Du hast jetzt ${zahl} ${zahl === 1 ? 'Kauf' : 'Käufe'}${neu > vorher ? ` und bist ${STUFEN[neu].name}` : ''}.`;
});
let gesperrtBis = 0;
setInterval(() => {
  if (kasseGeklickt) return;
  const h = $('#tasche-hinweis');
  if (!drin.length) {
    gesperrtBis = 0;
    h.textContent = 'In der Tasche bleibt jedes Teil 15 Minuten für dich gesperrt.';
    return;
  }
  if (!gesperrtBis) gesperrtBis = Date.now() + 15 * 60 * 1000;
  const s = Math.max(0, Math.round((gesperrtBis - Date.now()) / 1000));
  h.textContent = s ? `In der Tasche gesperrt: noch ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} Minuten` : 'Die 15 Minuten sind um. Die Teile sind wieder frei.';
}, 1000);
addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  oeffneTasche(false);
  schliesseMenue();
});
zeichneTasche();

/* ---------- Geprüft: vier Stellen am Teil ---------- */
const buehne = $('#buehne');
const pruefTeil = $('#pruef-teil');
const pruefListe = $('#pruef-liste');
PRUEFPUNKTE.forEach((p, i) => {
  pruefListe.insertAdjacentHTML('beforeend', `<li data-p="${i}" tabindex="0"><i>${i + 1}</i><div><b>${p.wort}</b><span>${p.satz}</span></div></li>`);
  pruefTeil.insertAdjacentHTML('beforeend', `<i class="pruef-nr" data-p="${i}" style="left:${p.x}%;top:${p.y}%;--i:${i}" aria-hidden="true">${i + 1}</i>`);
});
function zeigePunkt(n: number | null) {
  $$('[data-p]', pruefListe).forEach((el) => el.classList.toggle('an', Number(el.dataset.p) === n));
  $$('.pruef-nr', pruefTeil).forEach((el) => el.classList.toggle('an', Number(el.dataset.p) === n));
}
pruefListe.addEventListener('pointerover', (e) => {
  const li = (e.target as HTMLElement).closest<HTMLElement>('[data-p]');
  if (li) zeigePunkt(Number(li.dataset.p));
});
pruefListe.addEventListener('focusin', (e) => zeigePunkt(Number((e.target as HTMLElement).closest<HTMLElement>('[data-p]')?.dataset.p ?? -1)));
pruefListe.addEventListener('pointerleave', () => zeigePunkt(null));
if (ruhig) buehne.classList.add('geprueft');
else ScrollTrigger.create({ trigger: buehne, start: 'top 62%', once: true, onEnter: () => buehne.classList.add('geprueft') });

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
    const feld = uhrFelder[i];
    const alt = feld.dataset.z ?? '';
    if (alt === txt) return;
    feld.dataset.z = txt;
    feld.setAttribute('aria-label', txt);
    // nur die Ziffer rollt, die sich geändert hat
    feld.innerHTML = [...txt].map((z, n) => `<span class="ziffer${alt && alt[n] !== z ? ' rollt' : ''}" aria-hidden="true">${z}</span>`).join('');
  });
}
uhr();
setInterval(uhr, 1000);

const form = $<HTMLFormElement>('#alarm-form');
const hinweis = $('#alarm-hinweis');
form.addEventListener('submit', (e) => {
  e.preventDefault();
  const mail = $<HTMLInputElement>('#mail').value.trim();
  const ok = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(mail);
  hinweis.className = `alarm-hinweis ${ok ? 'ok' : 'fehler'}`;
  hinweis.textContent = ok ? `Steht. ${mailTag()} um 17:45 hast du Post. (Entwurf: es wird nichts gesendet.)` : 'Die Adresse stimmt so nicht. Schau noch mal drüber.';
  if (ok) form.reset();
});

/* ---------- Fragen ---------- */
const fragen = $('#fragen-liste');
fragen.innerHTML = FRAGEN.map(
  (q, i) => `<div class="frage zeig"><button aria-expanded="${i === 0}" aria-controls="a${i}">${q.f}<svg aria-hidden="true"><use href="#i-plus" /></svg></button><div class="frage-antwort" id="a${i}"><div><p>${q.a}</p></div></div></div>`,
).join('');
fragen.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('button');
  if (!b) return;
  const auf = b.getAttribute('aria-expanded') !== 'true';
  $$('button', fragen).forEach((x) => x.setAttribute('aria-expanded', 'false'));
  b.setAttribute('aria-expanded', String(auf));
  setTimeout(() => ScrollTrigger.refresh(), 550);
});

/* ---------- Rang: Bronze, Silber, Gold ---------- */
initRang(TEILE);
starteSzene(ruhig, springe);
aufAenderung(() => {
  zeigePreise();
  zeichneTasche();
  zeigeAlarm();
  uhr();
});
// In der Rang-Szene macht die Unterleiste Platz
new IntersectionObserver(([e]) => leiste.classList.toggle('weg', e.isIntersecting), { rootMargin: '-45% 0px -45% 0px' }).observe($('#rang-lauf'));

/* ---------- Auftritt ---------- */
function auftritt() {
  if (ruhig) return;
  gsap.from('.titel .zeile > span', { yPercent: 112, duration: 1.15, ease: 'power4.out', stagger: 0.09, delay: 0.05 });
  gsap.from('.titel-fuss > *', { opacity: 0, y: 16, duration: 0.8, ease: 'power2.out', stagger: 0.08, delay: 0.4 });
  gsap.from('.titel-film', { scale: 1.07, duration: 2.4, ease: 'power2.out' });
  ScrollTrigger.batch('.zeig', { start: 'top 92%', once: true, onEnter: (els) => gsap.from(els, { y: 36, opacity: 0, duration: 0.85, ease: 'power3.out', stagger: 0.07, clearProps: 'transform,opacity' }) });
  gsap.from('.alarm-bild', { yPercent: 12, ease: 'none', scrollTrigger: { trigger: '.alarm-tafel', start: 'top bottom', end: 'bottom top', scrub: true } });
}
let warte = 0;
addEventListener('resize', () => {
  clearTimeout(warte);
  warte = window.setTimeout(() => {
    passeWortmarke();
    setzeGleiter();
    ScrollTrigger.refresh();
  }, 180);
});
passeWortmarke();
(document.fonts?.ready ?? Promise.resolve()).then(() => {
  passeWortmarke();
  setzeGleiter();
  requestAnimationFrame(auftritt);
});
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
