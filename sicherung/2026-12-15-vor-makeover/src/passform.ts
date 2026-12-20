// Passform („Mein Maß“): Wer eine Jacke hat, die gut passt, misst sie einmal flach liegend aus. Danach steht an jeder Jacke
// und Weste im Laden, ob sie passt: als Urteil an der Kachel, als Tabelle mit Unterschied je Maß und als zweite Messlinie
// direkt im Foto. Gilt auf allen Seiten, gespeichert nur im Browser.
import type { Teil } from './api';

export type Schluessel = 'brust' | 'laenge' | 'aermel' | 'schulter';
/** Was ein Unterschied am Körper heißt: knapp darüber („lockerer“, „länger“), deutlich darüber, darunter. */
const FOLGE: Record<Schluessel, { locker: string; zuViel: string; zuWenig: string }> = {
  brust: { locker: 'sitzt lockerer', zuViel: 'Zu weit', zuWenig: 'Zu eng' },
  laenge: { locker: 'etwas länger', zuViel: 'Zu lang', zuWenig: 'Zu kurz' },
  aermel: { locker: 'etwas länger', zuViel: 'Zu lang', zuWenig: 'Zu kurz' },
  schulter: { locker: 'sitzt lockerer', zuViel: 'Zu breit', zuWenig: 'Zu schmal' },
};
export type MeinMass = Partial<Record<Schluessel, number>>;

/** Die vier Maße: Wort, wie gemessen, erlaubter Bereich, und wie ein Unterschied heißt (mehr, weniger). */
export const MASSE: { k: Schluessel; wort: string; wie: string; min: number; max: number; mehr: string; weniger: string }[] = [
  { k: 'brust', wort: 'Brust', wie: 'Achsel–Achsel', min: 35, max: 80, mehr: 'weiter', weniger: 'enger' },
  { k: 'laenge', wort: 'Länge', wie: 'Kragen–Saum', min: 40, max: 110, mehr: 'länger', weniger: 'kürzer' },
  { k: 'aermel', wort: 'Ärmel', wie: 'Naht–Bündchen', min: 40, max: 95, mehr: 'länger', weniger: 'kürzer' },
  { k: 'schulter', wort: 'Schulter', wie: 'Naht–Naht', min: 30, max: 65, mehr: 'breiter', weniger: 'schmaler' },
];
/** Bis zu so vielen Zentimetern Unterschied, in beide Richtungen, passt es wie deine Jacke. */
export const SPIEL = 2;
/** Weiter oder länger bis zu so vielen Zentimetern passt es noch und sitzt lockerer. Enger oder kürzer gibt es keinen Spielraum. */
export const NOCH = 4;
/** Der Satz zu den Grenzen, wo das Urteil steht: dieselben Wörter wie im Urteil. */
/** Die Grenzen mit denselben Wörtern wie Urteil und Tabelle; die Farbmarken erklären die Zonen der Skala. */
/** Was die Teile der Stufe „nah“ tun, als Satzende nach der Zahl: „sitzt lockerer“, „sind etwas länger“, beides. */
export function nahSatz(folgen: Set<string>, n: number) {
  const locker = folgen.has('sitzt lockerer');
  const laenger = folgen.has('etwas länger');
  const a = n === 1 ? 'sitzt lockerer' : 'sitzen lockerer';
  const b = n === 1 ? 'ist etwas länger' : 'sind etwas länger';
  return locker && laenger ? `${a} oder ${b}` : laenger ? b : a;
}
export const GRENZEN = [
  `<i class="pf-z spiel"></i>Bis ${SPIEL} cm mehr oder weniger: passt wie deine Jacke`,
  `<i class="pf-z noch"></i>Über ${SPIEL} bis ${NOCH} cm mehr: sitzt lockerer oder ist etwas länger`,
  // „zu“ ist eine Stufe: eine Marke, zwei Zeilen (mehr, weniger)
  `<i class="pf-z zu"></i>Über ${NOCH} cm mehr: zu\u00a0weit, zu\u00a0lang oder zu\u00a0breit<br />Über ${SPIEL} cm weniger: zu\u00a0eng, zu\u00a0kurz oder zu\u00a0schmal`,
]
  .map((z) => `<li>${z}</li>`)
  .join('');

const ABLAGE = 'tvm-mass';
export function lies(): MeinMass {
  try {
    const roh = JSON.parse(localStorage.getItem(ABLAGE) || '{}') as Record<string, unknown>;
    const m: MeinMass = {};
    for (const { k, min, max } of MASSE) {
      const v = Number(roh[k]);
      if (Number.isFinite(v) && v >= min && v <= max) m[k] = Math.round(v);
    }
    return m;
  } catch {
    return {};
  }
}
export function speichere(m: MeinMass) {
  try {
    localStorage.setItem(ABLAGE, JSON.stringify(m));
  } catch {
    /* privater Modus: gilt nur für diese Seite */
  }
}
export const hat = (m: MeinMass) => MASSE.some(({ k }) => m[k] !== undefined);

/** Die Maße eines Teils nach Schlüssel. Verglichen werden nur Jacken (alle vier Maße) und Westen (Brust und Länge). */
export function masseVon(t: Teil): MeinMass {
  const m: MeinMass = {};
  if (t.kat !== 'Jacken' && t.kat !== 'Westen') return m;
  if (t.mass?.wort.endsWith('Brust')) m.brust = t.mass.cm;
  if (t.laenge) m.laenge = t.laenge;
  if (t.kat === 'Westen') return m;
  for (const x of t.masse ?? []) {
    const w = x.wort.toLowerCase();
    if (w.startsWith('ärmel') || w.startsWith('aermel')) m.aermel = x.cm;
    if (w.startsWith('schulter')) m.schulter = x.cm;
  }
  return m;
}

export interface Vergleich {
  k: Schluessel;
  wort: string;
  teil: number;
  deins: number;
  /** Teil minus deins, in cm */
  d: number;
  /** was es heißt: „passt“, „sitzt lockerer“, „zu eng“ */
  satz: string;
  /** Betrag und Richtung für das Urteil: „4 cm weiter“ */
  wie: string;
  stufe: 'gut' | 'nah' | 'fern';
}
/** Alle Maße, die das Teil und dein Teil beide haben. */
export function vergleiche(t: Teil, m: MeinMass): Vergleich[] {
  const tm = masseVon(t);
  return MASSE.filter(({ k }) => tm[k] !== undefined && m[k] !== undefined).map(({ k, wort, mehr, weniger }) => {
    const d = tm[k]! - m[k]!;
    const a = Math.abs(d);
    const richtung = d > 0 ? mehr : weniger;
    const f = FOLGE[k];
    const stufe = a <= SPIEL ? 'gut' : d > 0 && d <= NOCH ? 'nah' : 'fern';
    const satz = stufe === 'gut' ? 'passt' : stufe === 'nah' ? f.locker : (d > 0 ? f.zuViel : f.zuWenig).toLowerCase();
    return { k, wort, teil: tm[k]!, deins: m[k]!, d, satz, wie: `${a} cm ${richtung}`, stufe };
  });
}
const gross = (s: string) => s[0].toUpperCase() + s.slice(1);
const betrag = (d: number) => `${d > 0 ? '+' : '−'}${Math.abs(d)}\u00a0cm`;
/** Das Urteil für Kachel und Teil-Seite, mit denselben Wörtern wie Legende und Tabelle: „Passt wie deine Jacke“,
 *  „Sitzt lockerer: Brust +4 cm“ (oder „Etwas länger: …“), „Zu kurz: Länge −4 cm“. `folge` ist das Wort der Stufe. */
export function urteil(t: Teil, m: MeinMass): { text: string; klasse: 'gut' | 'nah' | 'fern'; folge: string } | null {
  const v = vergleiche(t, m);
  if (!v.length) return null;
  const nach = (s: string) => v.filter((x) => x.stufe === s).sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
  const fern = nach('fern');
  if (fern.length) {
    const x = fern[0];
    const folge = x.d > 0 ? FOLGE[x.k].zuViel : FOLGE[x.k].zuWenig;
    return { text: `${folge}: ${x.wort} ${betrag(x.d)}`, klasse: 'fern', folge: folge.toLowerCase() };
  }
  const nah = nach('nah');
  if (nah.length) {
    const x = nah[0];
    return { text: `${gross(FOLGE[x.k].locker)}: ${x.wort} ${betrag(x.d)}`, klasse: 'nah', folge: FOLGE[x.k].locker };
  }
  return { text: 'Passt wie deine Jacke', klasse: 'gut', folge: 'passt' };
}

/** Die Zeichnung: eine Jacke flach liegend mit den vier Messlinien, nummeriert wie die Felder. */
export const ANLEITUNG = `<svg class="pf-bild" viewBox="0 0 220 230" role="img" aria-label="So misst du: 1 Brust von Achsel zu Achsel, 2 Länge vom Kragenansatz bis zum Saum, 3 Ärmel von der Schulternaht bis zum Bündchen, 4 Schulter von Naht zu Naht">
  <path class="pf-jacke" d="M93 26 L60 38 L28 156 L45 162 L70 92 L70 212 L150 212 L150 92 L175 162 L192 156 L160 38 L127 26 Q110 42 93 26 Z" />
  <path class="pf-naht" d="M110 36 V212 M60 38 L70 92 M160 38 L150 92" />
  <g class="pf-linie"><path d="M70 100 H150 M70 94 V106 M150 94 V106" /><circle cx="110" cy="100" r="10" /><text x="110" y="105">1</text></g>
  <g class="pf-linie"><path d="M132 30 V212 M126 30 H138 M126 212 H138" /><circle cx="132" cy="155" r="10" /><text x="132" y="160">2</text></g>
  <g class="pf-linie"><path d="M167 32 L199 152 M161 34 L173 30 M193 154 L205 150" /><circle cx="183" cy="92" r="10" /><text x="183" y="97">3</text></g>
  <g class="pf-linie"><path d="M60 22 H160 M60 16 V28 M160 16 V28" /><circle cx="110" cy="22" r="10" /><text x="110" y="27">4</text></g>
</svg>`;

/** Das Formular: Zeichnung links, vier nummerierte Felder rechts. `vor` macht die Kennungen eindeutig. */
export function formular(vor: string, m: MeinMass) {
  const felder = MASSE.map(
    ({ k, wort, wie, min, max }, i) =>
      `<div class="feld im pf-feld"><input id="${vor}-${k}" name="${k}" type="number" inputmode="numeric" min="${min}" max="${max}" placeholder=" " value="${m[k] ?? ''}" aria-describedby="${vor}-${k}-wie" /><label for="${vor}-${k}">${wort} in cm</label><i class="pf-nr" aria-hidden="true">${i + 1}</i><span class="pf-wie" id="${vor}-${k}-wie">${wie}</span></div>`,
  ).join('');
  return `${ANLEITUNG}<div class="pf-rechts"><p class="pf-satz">Leg eine Jacke, die dir gut passt, flach hin und miss sie aus. Das ist dein Maß: Jede Jacke und Weste im Laden wird damit verglichen. Jedes Feld ist freiwillig, Brust und Länge sagen am meisten.</p><div class="pf-felder">${felder}</div><p class="fehlertext pf-fehler" role="alert" hidden></p><div class="pf-knoepfe"><button class="knopf" type="submit">Vergleichen</button><button class="zeilenknopf" type="button" data-pf-weg>Maße löschen</button></div></div>`;
}

/** Hängt Speichern und Löschen an ein Formular. `fertig` läuft nach jeder Änderung mit dem neuen Stand. */
export function binde(form: HTMLFormElement, fertig: (m: MeinMass) => void) {
  const fehler = form.querySelector<HTMLElement>('.pf-fehler')!;
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const m: MeinMass = {};
    const falsch: string[] = [];
    for (const { k, wort, min, max } of MASSE) {
      const feld = form.querySelector<HTMLInputElement>(`[name="${k}"]`)!;
      const roh = feld.value.trim().replace(',', '.');
      feld.closest('.feld')!.classList.remove('falsch');
      if (!roh) continue;
      const v = Math.round(Number(roh));
      if (!Number.isFinite(v) || v < min || v > max) {
        falsch.push(`${wort} zwischen ${min} und ${max} cm`);
        feld.closest('.feld')!.classList.add('falsch');
      } else m[k] = v;
    }
    fehler.hidden = !falsch.length;
    fehler.textContent = falsch.length ? `Bitte prüfen: ${falsch.join(', ')}.` : '';
    if (falsch.length) return;
    if (!hat(m)) {
      fehler.hidden = false;
      fehler.textContent = 'Trag mindestens ein Maß ein, am besten die Brust.';
      return;
    }
    speichere(m);
    fertig(m);
  });
  form.querySelector('[data-pf-weg]')!.addEventListener('click', () => {
    form.querySelectorAll<HTMLInputElement>('input').forEach((f) => {
      f.value = '';
      f.closest('.feld')!.classList.remove('falsch');
    });
    fehler.hidden = true;
    speichere({});
    fertig({});
  });
}

/** Kurzform deines Maßes für einen Knopf: „Brust 54 · Länge 68“. */
export const kurz = (m: MeinMass) =>
  MASSE.filter(({ k }) => m[k] !== undefined)
    .map(({ k, wort }) => `${wort}\u00a0${m[k]}`) // „Ärmel 64“ bricht nie zwischen Wort und Zahl
    .join(', '); // Kommas: Bricht die Zeile, steht am Ende ein Komma statt eines Trennpunkts

