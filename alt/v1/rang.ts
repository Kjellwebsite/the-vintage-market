// Rang-System: Bronze, Silber, Gold. Zählt automatisch mit jedem Kauf.
// Im Entwurf leben Käufe, Reservierung und verkaufte Teile im Browser; im echten Laden kommt die Kaufzahl aus dem Kundenkonto.
import type { Teil } from './data';

export const STUFEN = [
  { name: 'Bronze', ab: 0, abText: 'Ab dem ersten Besuch', vorteile: ['Zugang zu jedem Drop, freitags um 18 Uhr'] },
  { name: 'Silber', ab: 2, abText: 'Ab 2 Käufen', vorteile: ['10 % auf alles, in jedem Drop'] },
  { name: 'Gold', ab: 5, abText: 'Ab 5 Käufen', vorteile: ['10 % auf alles, in jedem Drop', '24 Stunden früher im Drop', '1 Reservierung pro Drop'] },
] as const;

const K_KAEUFE = 'tvm-kaeufe';
const K_HALT = 'tvm-reserviert';
const K_WEG = 'tvm-verkauft';

function lies<T>(schluessel: string, sonst: T): T {
  try {
    const v = localStorage.getItem(schluessel);
    return v === null ? sonst : (JSON.parse(v) as T);
  } catch {
    return sonst;
  }
}
function schreib(schluessel: string, wert: unknown) {
  try {
    localStorage.setItem(schluessel, JSON.stringify(wert));
  } catch {
    /* privater Modus: gilt nur für diese Sitzung */
  }
}

let kaeufe = Math.max(0, Math.min(99, Number(lies(K_KAEUFE, 0)) || 0));
let gehalten: string | null = lies<string | null>(K_HALT, null);
let verkauft: string[] = lies<string[]>(K_WEG, []);
const hoerer: (() => void)[] = [];

export const anzahlKaeufe = () => kaeufe;
export const stufe = () => (kaeufe >= STUFEN[2].ab ? 2 : kaeufe >= STUFEN[1].ab ? 1 : 0);
export const rabatt = () => (stufe() >= 1 ? 0.1 : 0);
export const preisFuer = (t: Teil) => Math.round(t.preis * (1 - rabatt()) * 100) / 100;
export const reserviert = () => (stufe() === 2 ? gehalten : null);
export const istVerkauft = (id: string) => verkauft.includes(id);
export const aufAenderung = (fn: () => void) => void hoerer.push(fn);
const melde = () => hoerer.forEach((fn) => fn());

export function setzeKaeufe(n: number) {
  kaeufe = Math.max(0, Math.min(99, Math.round(n)));
  schreib(K_KAEUFE, kaeufe);
  melde();
}
// Ein Kauf ist eine Bestellung, egal wie viele Teile darin liegen.
export function kaufe(ids: string[]) {
  verkauft = [...new Set([...verkauft, ...ids])];
  if (gehalten && ids.includes(gehalten)) gehalten = null;
  schreib(K_WEG, verkauft);
  schreib(K_HALT, gehalten);
  setzeKaeufe(kaeufe + 1);
}
export function reserviere(id: string | null) {
  gehalten = id;
  schreib(K_HALT, gehalten);
  melde();
}
export function entwurfZuruecksetzen() {
  kaeufe = 0;
  gehalten = null;
  verkauft = [];
  [K_KAEUFE, K_HALT, K_WEG].forEach((k) => {
    try {
      localStorage.removeItem(k);
    } catch {
      /* nichts zu tun */
    }
  });
  melde();
}

const kaufWort = (n: number) => `${n} ${n === 1 ? 'Kauf' : 'Käufe'}`;
const mitKauf = (n: number) => `${n} ${n === 1 ? 'Kauf' : 'Käufen'}`;

export function initRang(teile: Teil[], ruhig: boolean) {
  const raster = document.querySelector<HTMLElement>('#rang-raster')!;
  const canvas = document.querySelector<HTMLCanvasElement>('#rang-bild')!;
  raster.insertAdjacentHTML(
    'beforeend',
    STUFEN.map(
      (s, i) => `<article class="stufe" data-stufe="${i}">
        <div class="rang-platz" data-nr="${'I'.repeat(i + 1)}"></div>
        <div class="stufe-text">
          <p class="stufe-ab">${s.abText}</p>
          <h3 class="titelzeile">${s.name}</h3>
          <ul>${s.vorteile.map((v) => `<li>${v}</li>`).join('')}</ul>
          <p class="stufe-marke" hidden>Dein Rang</p>
        </div>
      </article>`,
    ).join(''),
  );
  const karten = [...raster.querySelectorAll<HTMLElement>('.stufe')];
  const weg = document.querySelector<HTMLElement>('#rang-weg')!;
  weg.innerHTML = `<div class="weg-spur">${[1, 2, 3, 4, 5].map((n) => `<i data-n="${n}"></i>`).join('')}</div><div class="weg-namen"><span>Bronze</span><span style="--bei:2">Silber, 2 Käufe</span><span style="--bei:5">Gold, 5 Käufe</span></div>`;
  const stand = document.querySelector<HTMLElement>('#rang-stand')!;
  const zahl = document.querySelector<HTMLElement>('#kauf-zahl')!;
  const kopf = document.querySelector<HTMLElement>('#kopf-rang');

  let drei: { aktualisiere(): void } | null = null;
  function zeige() {
    const s = stufe();
    karten.forEach((k, i) => {
      k.classList.toggle('aktuell', i === s);
      k.classList.toggle('zu', i > s);
      k.querySelector<HTMLElement>('.stufe-marke')!.hidden = i !== s;
    });
    weg.querySelectorAll<HTMLElement>('.weg-spur i').forEach((i) => i.classList.toggle('voll', Number(i.dataset.n) <= kaeufe));
    zahl.textContent = String(kaeufe);
    if (kopf) kopf.textContent = `Rang: ${STUFEN[s].name}`;
    const imMenue = document.querySelector<HTMLElement>('#menue-rang');
    if (imMenue) imMenue.textContent = `Rang: ${STUFEN[s].name}`;
    const amHandy = document.querySelector<HTMLElement>('#handy-rang');
    if (amHandy) amHandy.textContent = STUFEN[s].name;
    const halt = reserviert();
    const haltTeil = halt ? teile.find((t) => t.id === halt) : null;
    stand.textContent =
      s === 0
        ? `Du bist Bronze${kaeufe ? ` mit ${mitKauf(kaeufe)}` : ''}. Noch ${kaufWort(2 - kaeufe)} bis Silber.`
        : s === 1
          ? `Du bist Silber mit ${mitKauf(kaeufe)}. 10 % sind an jedem Teil schon abgezogen. Noch ${kaufWort(5 - kaeufe)} bis Gold.`
          : `Du bist Gold mit ${mitKauf(kaeufe)}. Drop 15 öffnet für dich 24 Stunden früher. ${haltTeil ? `Reserviert in Drop 14: ${haltTeil.marke} ${haltTeil.name}.` : 'Deine Reservierung in Drop 14 ist noch frei.'}`;
    drei?.aktualisiere();
  }
  aufAenderung(zeige);
  zeige();

  // Vorführ-Steuerung nur mit ?entwurf in der Adresse
  document.querySelector<HTMLElement>('.rang-entwurf')!.hidden = !new URLSearchParams(location.search).has('entwurf');
  document.querySelector('#kauf-plus')!.addEventListener('click', () => setzeKaeufe(kaeufe + 1));
  document.querySelector('#kauf-minus')!.addEventListener('click', () => setzeKaeufe(kaeufe - 1));
  document.querySelector('#kauf-null')!.addEventListener('click', entwurfZuruecksetzen);

  // 3D erst laden, wenn der Abschnitt in die Nähe kommt
  const plaetze = karten.map((k) => k.querySelector<HTMLElement>('.rang-platz')!);
  const beobachter = new IntersectionObserver(
    ([e]) => {
      if (!e.isIntersecting) return;
      beobachter.disconnect();
      import('./rang3d')
        .then((m) => {
          drei = m.starteRang3d(canvas, plaetze, stufe, ruhig);
          raster.classList.add('mit3d');
        })
        .catch(() => raster.classList.add('ohne3d'));
    },
    { rootMargin: '900px' },
  );
  beobachter.observe(raster);
}
