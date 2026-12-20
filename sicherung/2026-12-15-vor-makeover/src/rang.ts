// Rang-System: Bronze, Silber, Gold. Der Rang kommt aus dem Kundenkonto im Backend und zählt mit jeder bezahlten Bestellung.
import { aufAenderung, laden, setzeEntwurf } from './api';
import { $, $$, NAMEN, par, uhrzeit, versuche } from './rahmen';

export const stufe = () => laden().ich.stufe;
export const kaeufe = () => laden().ich.kaeufe;
/** Nachlass in Prozent. Gilt nur, wenn der Kunde angemeldet ist. */
export const rabatt = () => laden().ich.rabatt;

const kaufWort = (n: number) => `${n} ${n === 1 ? 'Kauf' : 'Käufe'}`;
const mitKauf = (n: number) => `${n} ${n === 1 ? 'Kauf' : 'Käufen'}`;

/** Was ein Rang bringt, in den Worten der Seite. */
export function vorteile(s: number): string[] {
  const r = laden().regeln;
  if (s === 0) return ['Zugang zu jedem Drop, freitags um 18 Uhr'];
  const nachlass = `${r.rabatt} % auf alles, in jedem Drop`;
  return s === 1 ? [nachlass] : [nachlass, `${r.frueherStunden} Stunden früher im Drop`, '1 Reservierung pro Drop'];
}

/** Satz zum Stand des Besuchers, für Rang-Abschnitt, Konto und Danke-Seite. */
export function standSatz(): string {
  const { ich, regeln: r, drop } = laden();
  const n = ich.kaeufe;
  if (ich.stufe === 0) return `Du bist Bronze${n ? ` mit ${mitKauf(n)}` : ''}. Noch ${kaufWort(r.silberAb - n)} bis Silber.`;
  if (ich.stufe === 1) return `Du bist Silber mit ${mitKauf(n)}. ${r.rabatt} % sind an jedem Teil schon abgezogen. Noch ${kaufWort(r.goldAb - n)} bis Gold.`;
  const halt = ich.reservierungen.find((x) => x.drop === drop?.nr) ?? null;
  const teil = halt ? laden().teile.find((t) => t.id === halt.id) : null;
  if (ich.reservierungen.length > 1) return `Du bist Gold mit ${mitKauf(n)}. Jeder Drop öffnet für dich ${r.frueherStunden} Stunden früher. ${ich.reservierungen.length} Reservierungen laufen, eine je Drop.`;
  const reserv = teil && halt ? `Reserviert bis ${uhrzeit(halt.bis)}: ${teil.marke} ${teil.name}.` : drop && ich.reservVerbraucht.includes(drop.nr) ? `Deine Reservierung in Drop ${drop.nr} ist aufgebraucht.` : drop ? `Deine Reservierung in Drop ${drop.nr} ist noch frei.` : '';
  return `Du bist Gold mit ${mitKauf(n)}. Jeder Drop öffnet für dich ${r.frueherStunden} Stunden früher. ${reserv}`;
}

/** Rang-Abschnitt der Startseite: Satz zum Stand, Marke an der Spur, Zahlen aus den Regeln, Vorführ-Steuerung. */
export function initRang() {
  const stand = $('#rang-stand');
  const konto = $('#rang-konto');
  const zahl = $('#kauf-zahl');
  const stufen = $$('.st-stufe');

  function zeige() {
    const { ich, regeln } = laden();
    zahl.textContent = String(ich.kaeufe);
    // Umbau 12.12.: Die Spalte deines Rangs trägt „Dein Rang“, jeder Balken füllt sich bis zu seiner Schwelle
    const k = ich.kaeufe;
    const fuellung = [1, Math.min(1, k / regeln.silberAb), Math.min(1, Math.max(0, (k - regeln.silberAb) / (regeln.goldAb - regeln.silberAb)))];
    stufen.forEach((el, i) => {
      el.classList.toggle('dein', i === ich.stufe);
      el.querySelector<HTMLElement>('.st-balken i')?.style.setProperty('--p', fuellung[i].toFixed(3));
    });
    const fremd = !ich.angemeldet && !ich.entwurf;
    stand.textContent = fremd ? 'Du bist Bronze. Dein Rang zählt mit, sobald du mit deiner E-Mail-Adresse angemeldet bist.' : standSatz();
    konto.hidden = !fremd;
    $$('[data-regel]').forEach((el) => (el.textContent = String(regeln[el.dataset.regel as keyof typeof regeln])));
  }
  aufAenderung(zeige);
  zeige();

  // Vorführ-Steuerung: nur mit ?entwurf in der Adresse und nur, wenn der Server im Entwurf läuft
  $('.rang-entwurf').hidden = !(par.has('entwurf') && laden().entwurf);
  $('#kauf-plus').addEventListener('click', () => versuche(() => setzeEntwurf(kaeufe() + 1)));
  $('#kauf-minus').addEventListener('click', () => versuche(() => setzeEntwurf(Math.max(0, kaeufe() - 1))));
  $('#kauf-null').addEventListener('click', () => versuche(() => setzeEntwurf(null)));
}

export { NAMEN };
