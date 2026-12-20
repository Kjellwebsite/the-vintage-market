// Auslage (Umbau 10.12.2026, „Ware groß“): der Drop Teil für Teil, bildschirmhoch, direkt nach dem Titel.
// Hinter jedem Teil steht seine Marke riesig, davor der Freisteller (hochskaliert), unten Name, Angaben, Preis, Tasche.
// Desktop: Die Bühne steht, Scrollen schiebt die Teile waagrecht durch. Handy und ruhige Bewegung: selbst wischen,
// jedes Teil rastet ein. Der Zähler unten zeigt, wo man ist.
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { laden, type Teil } from './api';
import { $, $$, bild, esc, euro, groesse as groesseWort, NAMEN, ruhig } from './rahmen';

gsap.registerPlugin(ScrollTrigger);

const zwei = (n: number) => String(n).padStart(2, '0');
const LAGE = { frei: 'In die Tasche', tasche: 'In der Tasche', fremd: 'Gerade vergeben', reserviert: 'Reserviert', verkauft: 'Verkauft' } as const;

function teilHtml(t: Teil, i: number, n: number) {
  const angaben = [groesseWort(t.groesse), `Zustand ${t.zustand}/10`, t.mass?.cm ? `${t.mass.wort} ${t.mass.cm} cm` : '', t.laenge ? `Länge ${t.laenge} cm` : ''].filter(Boolean);
  // Marke in Zeilen, je Wort eine: so trägt auch „Louis Vuitton“ groß
  const worte = t.marke.toUpperCase().split(/\s+/);
  const laengstes = Math.max(...worte.map((w) => w.length));
  return `<article class="al-teil" data-id="${t.id}" aria-label="${esc(`${t.marke} ${t.name}`)}">
    <p class="al-wort" aria-hidden="true" style="--z:${laengstes};--zeilen:${worte.length}">${worte.map((w) => `<span>${esc(w)}</span>`).join('')}</p>
    <a class="al-bild" href="/teil/${t.id}" tabindex="-1" aria-hidden="true" style="--ar:${t.b && t.h ? (t.b / t.h).toFixed(4) : '0.75'}">${bild(t, '(max-width: 760px) 84vw, 44vw', i < 2)}</a>
    <div class="al-text">
      <span class="al-nr">${zwei(i + 1)}<i>/</i>${zwei(n)}</span>
      <h3><a href="/teil/${t.id}"><b>${esc(t.marke)}</b><span>${esc(t.name)}</span></a></h3>
      <p class="al-angaben">${angaben.map((a) => `<span>${esc(a)}</span>`).join('')}</p>
    </div>
    <div class="al-kauf">
      <p class="al-preis" data-al-preis></p>
      <button class="knopf" data-dazu="${t.id}">In die Tasche</button>
    </div>
  </article>`;
}

export function starteAuslage() {
  const sek = $('#auslage');
  const zug = $('#al-zug');
  const kopf = $('#al-kopf');
  const nr = $('#al-nr');
  const lauf = $('#al-lauf');
  let gezeichnet = '';
  let teile: HTMLElement[] = [];
  let steuerung: gsap.MatchMedia | null = null;
  const handy = matchMedia('(max-width: 760px)');

  function zeichne() {
    const l = laden();
    const d = l.drop;
    // Nur der laufende Drop, höchstens acht Teile (seit 12.12. liegen 17 Teile im Laden); der Rest steht im Katalog
    const imDrop = d ? l.teile.filter((t) => t.drop === d.nr) : [];
    const auswahl = (imDrop.length ? imDrop : l.teile).slice(0, 8);
    const kennung = auswahl.map((t) => t.id).join('|');
    if (kennung === gezeichnet) return false;
    gezeichnet = kennung;
    const n = auswahl.length;
    const alle = l.teile.length;
    sek.hidden = !n;
    const imDropN = imDrop.length || n;
    kopf.innerHTML = `<p class="al-drop">${d ? `Drop ${d.nr}` : 'Drop'}</p><p class="al-satz"><b>${imDropN} ${imDropN === 1 ? 'Teil' : 'Teile'} neu.</b> Jedes gibt es einmal. Neu jeden Freitag um 18&nbsp;Uhr.</p>`;
    zug.innerHTML =
      auswahl.map((t, i) => teilHtml(t, i, n)).join('') +
      `<a class="al-ende" href="#drop"><span>Alle ${alle} Teile</span><b>mit Größe, Mein Maß und Filter</b><i aria-hidden="true">↓</i></a>`;
    teile = $$('.al-teil', zug);
    lauf.style.setProperty('--n', String(n));
    return true;
  }

  // Preis je Rang und Zustand der Knöpfe; die Tasche-Knöpfe hier folgen derselben Regel wie überall
  function zeigeStand() {
    const { ich, teile: alle } = laden();
    teile.forEach((el) => {
      const t = alle.find((x) => x.id === el.dataset.id);
      if (!t) return;
      const fort = t.lage === 'verkauft';
      const alt = ich.rabatt ? t.preis : t.alt;
      $('[data-al-preis]', el).innerHTML = fort ? 'Verkauft' : `${euro(t.meinPreis)}${alt ? ` <s>${euro(alt)}</s>` : ''}${ich.rabatt ? `<em>${NAMEN[ich.stufe]} −${ich.rabatt} %</em>` : ''}`;
      el.classList.toggle('verkauft', fort);
      const k = $<HTMLButtonElement>('[data-dazu]', el);
      k.disabled = t.lage !== 'frei';
      k.textContent = LAGE[t.lage];
    });
  }

  // Zähler: das Teil, dessen Mitte der Bildmitte am nächsten steht; der Lauf folgt dem Weg
  function setzeZaehler(anteil: number) {
    const n = teile.length || 1;
    let i = 0;
    let best = Infinity;
    teile.forEach((el, k) => {
      const r = el.getBoundingClientRect();
      const d = Math.abs(r.left + r.width / 2 - innerWidth / 2);
      if (d < best) [best, i] = [d, k];
    });
    nr.textContent = `${zwei(i + 1)} / ${zwei(n)}`;
    lauf.style.setProperty('--a', anteil.toFixed(4));
  }

  function bewege() {
    steuerung?.revert();
    steuerung = gsap.matchMedia();
    if (ruhig) return;
    steuerung.add('(min-width: 761px)', () => {
      const weg = () => Math.max(0, zug.scrollWidth - innerWidth);
      const zugTween: gsap.core.Tween = gsap.to(zug, {
        x: () => -weg(),
        ease: 'none',
        // der Zähler folgt dem Zug selbst (mit Nachlauf), nicht dem Scrollstand. GSAP rechnet den ersten Schritt
        // schon beim Anlegen, bevor zugTween zugewiesen ist: deshalb this statt der Variable
        onUpdate(this: gsap.core.Tween) {
          setzeZaehler(this.progress());
        },
        scrollTrigger: {
          trigger: sek,
          start: 'top top',
          end: () => `+=${weg()}`,
          pin: true,
          scrub: 0.7,
          invalidateOnRefresh: true,
        },
      });
      // Tiefe: Die Marke wandert langsamer als das Teil, das Teil hebt sich beim Ankommen
      teile.forEach((el) => {
        gsap.fromTo($('.al-wort', el), { xPercent: 6 }, { xPercent: -6, ease: 'none', scrollTrigger: { trigger: el, containerAnimation: zugTween, start: 'left right', end: 'right left', scrub: true } });
        gsap.fromTo($('.al-bild', el), { scale: 0.9, yPercent: 4 }, { scale: 1, yPercent: 0, ease: 'none', scrollTrigger: { trigger: el, containerAnimation: zugTween, start: 'left right', end: 'center center', scrub: true } });
      });
    });
  }

  // Am Handy (und ohne Bewegung) wischt man selbst: der Zähler folgt dem Wischen
  zug.addEventListener(
    'scroll',
    () => {
      const max = zug.scrollWidth - zug.clientWidth;
      if (max > 0) setzeZaehler(zug.scrollLeft / max);
    },
    { passive: true },
  );

  function zeige() {
    const neu = zeichne();
    zeigeStand();
    if (neu) {
      setzeZaehler(0);
      bewege();
      ScrollTrigger.refresh();
    }
  }
  handy.addEventListener('change', () => ScrollTrigger.refresh());
  return { zeige };
}
