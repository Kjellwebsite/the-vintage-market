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

// Stand des Besuchers: Kopfzeile, Menü, Satz über der Szene und die Marke "du" an der Spur.
export function initRang(teile: Teil[]) {
  const stand = document.querySelector<HTMLElement>('#rang-stand')!;
  const zahl = document.querySelector<HTMLElement>('#kauf-zahl')!;
  const kopf = document.querySelector<HTMLElement>('#kopf-rang')!;
  const imMenue = document.querySelector<HTMLElement>('#menue-rang')!;
  const spur = [...document.querySelectorAll<HTMLElement>('#rang-spur button')];

  function zeige() {
    const s = stufe();
    zahl.textContent = String(kaeufe);
    kopf.dataset.stufe = String(s);
    kopf.querySelector('span')!.textContent = STUFEN[s].name;
    imMenue.textContent = `Dein Rang: ${STUFEN[s].name}`;
    spur.forEach((b, i) => b.classList.toggle('dein', i === s));
    // weitere Stellen mit dem Rang: Titel und Unterleiste am Handy
    document.querySelectorAll<HTMLElement>('[data-rang]').forEach((el) => {
      el.dataset.stufe = String(s);
      const name = el.querySelector('[data-rangname]');
      if (name) name.textContent = STUFEN[s].name;
    });
    const halt = reserviert();
    const haltTeil = halt ? teile.find((t) => t.id === halt) : null;
    stand.textContent =
      s === 0
        ? `Du bist Bronze${kaeufe ? ` mit ${mitKauf(kaeufe)}` : ''}. Noch ${kaufWort(2 - kaeufe)} bis Silber.`
        : s === 1
          ? `Du bist Silber mit ${mitKauf(kaeufe)}. 10 % sind an jedem Teil schon abgezogen. Noch ${kaufWort(5 - kaeufe)} bis Gold.`
          : `Du bist Gold mit ${mitKauf(kaeufe)}. Drop 15 öffnet für dich 24 Stunden früher. ${haltTeil ? `Reserviert in Drop 14: ${haltTeil.marke} ${haltTeil.name}.` : 'Deine Reservierung in Drop 14 ist noch frei.'}`;
  }
  aufAenderung(zeige);
  zeige();

  // Vorführ-Steuerung nur mit ?entwurf in der Adresse
  document.querySelector<HTMLElement>('.rang-entwurf')!.hidden = !new URLSearchParams(location.search).has('entwurf');
  document.querySelector('#kauf-plus')!.addEventListener('click', () => setzeKaeufe(kaeufe + 1));
  document.querySelector('#kauf-minus')!.addEventListener('click', () => setzeKaeufe(kaeufe - 1));
  document.querySelector('#kauf-null')!.addEventListener('click', entwurfZuruecksetzen);
}
