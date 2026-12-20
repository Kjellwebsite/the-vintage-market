// Verbindung zum Backend und der gemeinsame Stand aller Ladenseiten. Jede Änderung liefert den ganzen Stand frisch zurück.

export interface Mass {
  wort: string;
  cm: number;
  y?: number;
  x0?: number;
  x1?: number;
  w?: number;
}
export type Lage = 'frei' | 'tasche' | 'fremd' | 'reserviert' | 'verkauft';
export interface Teil {
  id: string;
  marke: string;
  name: string;
  preis: number; // Cent
  alt: number | null;
  groesse: string;
  kat: string;
  zustand: number;
  marker: string | null;
  bild: string;
  bildKlein: string;
  b: number;
  h: number;
  bildtext: string;
  beschreibung: string;
  mass: Mass | null;
  laenge: number | null;
  /** weitere Fotos: unbearbeitete Ansicht, Nahaufnahmen */
  fotos: { bild: string; b: number; h: number; text: string }[];
  /** wo die Länge am Bild gemessen ist (Prozent der Bildhöhe); null, wenn keine Linie gesetzt ist */
  laengeLinie: { y0: number; y1: number } | null;
  /** weitere Maße neben dem Hauptmaß und der Länge */
  masse: { wort: string; cm: number }[];
  drop: number;
  dropStart: number;
  frueh: boolean; // gehört zu einem Drop, der für alle anderen noch nicht offen ist
  lage: Lage;
  bis: number | null;
  meinHalt: number | null;
  meinPreis: number;
}
export interface Regeln {
  silberAb: number;
  goldAb: number;
  rabatt: number;
  frueherStunden: number;
  reservStunden: number;
  tascheMinuten: number;
  kasseMinuten: number;
  freiAb: number;
  versand: number;
  versandEu: number;
}
export interface Laden {
  jetzt: number;
  drop: { nr: number; titel: string; start: number; notiz: string; gesamt: number; rest: number; frueh: boolean } | null;
  naechster: { nr: number; start: number; notiz: string; offenFuerMich: boolean; teile: number; goldAb: number; goldOffen: boolean } | null;
  teile: Teil[];
  tasche: Teil[];
  ich: { angemeldet: boolean; mail: string | null; name: string; kaeufe: number; stufe: number; rabatt: number; reservierung: { id: string; bis: number; drop: number } | null; reservierungen: { id: string; bis: number; drop: number }[]; reservVerbraucht: number[]; entwurf: boolean };
  offen: { nr: string; k: string; frist: number; summe: number } | null;
  regeln: Regeln;
  zahlung: 'test' | 'stripe';
  entwurf: boolean;
  mailAn: boolean;
  laender: [string, string][];
}

export class ApiFehler extends Error {
  constructor(
    public text: string,
    public status: number,
    public mehr: Record<string, unknown> = {},
  ) {
    super(text);
  }
}

let stand: Laden | null = null;
let versatz = 0; // Serveruhr minus Browseruhr in ms
const hoerer: (() => void)[] = [];

export const laden = () => stand!;
export const aufAenderung = (fn: () => void) => void hoerer.push(fn);
/** Jetzt nach der Uhr des Servers, damit Sperren und Drop-Start überall gleich ablaufen. */
export const jetzt = () => Date.now() + versatz;

function setze(neu: Laden) {
  stand = neu;
  versatz = neu.jetzt * 1000 - Date.now();
  hoerer.forEach((fn) => fn());
}

/* Schaufenster (seit 18.12.2026): Vorschau ohne Backend, z. B. auf Vercel. Gebaut mit VITE_SCHAUFENSTER=1 (tools/schaufenster.mjs).
   Der Stand kommt eingefroren aus /schaufenster/laden.json; alles, was etwas ändert oder ein Konto braucht, sagt freundlich ab.
   Die Zeiten werden so verschoben, dass der nächste Drop immer am kommenden Freitag um 18 Uhr startet. */
export const SCHAUFENSTER = import.meta.env.VITE_SCHAUFENSTER === '1';
const ZU = 'Der Laden öffnet bald. Bis dahin ist das hier die Vorschau, bestellen geht noch nicht.';
let schaufensterStand: Promise<Laden> | null = null;

function naechsterFreitag18(ab: number) {
  const z = new Date(ab);
  z.setHours(18, 0, 0, 0);
  z.setDate(z.getDate() + ((5 - z.getDay() + 7) % 7));
  if (z.getTime() <= ab) z.setDate(z.getDate() + 7);
  return z.getTime();
}

async function holeSchaufenster(): Promise<Laden> {
  const antwort = await fetch('/schaufenster/laden.json').catch(() => null);
  if (!antwort?.ok) throw new ApiFehler('Keine Verbindung zum Laden. Prüf dein Netz und versuch es noch einmal.', 0);
  const l = (await antwort.json()) as Laden;
  const jetztS = Math.floor(Date.now() / 1000);
  // Verschiebung in Sekunden: Der eingefrorene nächste Drop rückt auf den kommenden Freitag, 18 Uhr
  const d = l.naechster ? Math.round(naechsterFreitag18(Date.now()) / 1000) - l.naechster.start : 0;
  l.jetzt = jetztS;
  if (l.drop) l.drop.start += d;
  if (l.naechster) {
    l.naechster.start += d;
    l.naechster.goldAb += d;
    l.naechster.goldOffen = l.naechster.goldAb <= jetztS;
  }
  l.teile.forEach((t) => {
    t.dropStart += d;
    if (t.bis) t.bis += d;
  });
  return l;
}

async function rufe<T>(pfad: string, daten?: unknown): Promise<T> {
  if (SCHAUFENSTER) {
    if (daten !== undefined || !/^laden(\?|$)/.test(pfad)) throw new ApiFehler(ZU, 503);
    schaufensterStand ??= holeSchaufenster();
    // jedes Mal eine frische Kopie, damit niemand den gemeinsamen Stand verändert
    return structuredClone(await schaufensterStand) as T;
  }
  let antwort: Response;
  try {
    antwort = await fetch(`/api/${pfad}`, daten === undefined ? { credentials: 'same-origin' } : { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-tvm': '1' }, body: JSON.stringify(daten) });
  } catch {
    throw new ApiFehler('Keine Verbindung zum Laden. Prüf dein Netz und versuch es noch einmal.', 0);
  }
  let v: Record<string, unknown> = {};
  try {
    v = await antwort.json();
  } catch {
    /* leere oder unlesbare Antwort */
  }
  if (!antwort.ok) throw new ApiFehler(typeof v.fehler === 'string' ? v.fehler : 'Das hat gerade nicht geklappt. Versuch es noch einmal.', antwort.status, v);
  return v as T;
}

/** Holt den Stand. Mit `teil` zählt der Aufruf als Blick auf dieses Teil. */
export async function hole(teil?: string): Promise<Laden> {
  setze(await rufe<Laden>(`laden${teil ? `?teil=${encodeURIComponent(teil)}` : ''}`));
  return stand!;
}
/** Schreibende Aufrufe, die den ganzen Stand zurückgeben. */
async function aendere(pfad: string, daten: unknown) {
  setze(await rufe<Laden>(pfad, daten));
}
export const inTasche = (id: string) => aendere('tasche', { id });
export const ausTasche = (id: string) => aendere('tasche/weg', { id });
export const reserviere = (id: string | null) => aendere('reservieren', { id });
/** Hebt die Reservierung auf diesem einen Teil auf (Gold hat in jedem offenen Drop eine). */
export const gibFrei = (id: string) => aendere('reservieren', { von: id });
export const setzeEntwurf = (kaeufe: number | null) => aendere('entwurf', { kaeufe });
export const melde = (mail: string, code: string) => aendere('konto/anmelden', { mail, code });
export const meldeAb = () => aendere('konto/abmelden', {});
export const brichAb = (nr: string) => aendere('kasse/abbrechen', { nr });
export const fordereCode = (mail: string) => rufe<{ ok: boolean; entwurfCode?: string }>('konto/code', { mail });
export const alarm = (mail: string) => rufe<{ ok: boolean; bestaetigt: boolean; entwurfLink?: string }>('alarm', { mail });
export const bestelle = (adresse: Record<string, string>) => rufe<{ nr: string; k: string; summe: number; frist: number; weiter: string }>('kasse', adresse);
export const zahleTest = (nr: string, k: string) => rufe<{ ok: boolean }>('kasse/test', { nr, k });

export interface Posten {
  marke: string;
  name: string;
  preis: number;
  bezahlt: number;
  bild: string;
  /** das Foto in voller Größe (Danke-Seite) */
  bildGross: string;
  id: string;
  groesse: string;
}
export interface Bestellung {
  nr: string;
  k: string;
  status: 'offen' | 'bezahlt' | 'versendet' | 'zugestellt' | 'rueckgabe' | 'erstattet' | 'storniert' | 'klaerung' | 'verfallen' | 'abgebrochen';
  mail: string;
  name: string;
  strasse: string;
  plz: string;
  ort: string;
  land: string;
  zwischensumme: number;
  rabatt: number;
  versand: number;
  summe: number;
  stufe: number;
  zahlung: string;
  sendung: string;
  angelegt: number;
  bezahlt: number | null;
  versendet: number | null;
  zugestellt: number | null;
  rueckgabe: number | null;
  erstattet: number | null;
  /** bis wann sich die Bestellung zurückgeben lässt; null vor dem Versand */
  rueckgabeBis: number | null;
  frist: number;
  test: boolean;
  posten: Posten[];
  kauf?: { nummer: number; stufe: number; stufeVorher: number; kaeufe: number; angerechnet: number };
  regeln?: Regeln;
}
export const holeBestellung = (nr: string, k: string) => rufe<Bestellung>(`bestellung?nr=${encodeURIComponent(nr)}&k=${encodeURIComponent(k)}`);
export interface Konto {
  angemeldet: boolean;
  mail?: string;
  name?: string;
  kaeufe?: number;
  /** Käufe, die der Laden von Hand angerechnet hat; sie stehen nicht unter den Bestellungen */
  angerechnet?: number;
  stufe?: number;
  alarm?: boolean;
  bestellungen?: Bestellung[];
}
export const holeKonto = () => rufe<Konto>('konto');
export const meldeRueckgabe = (nr: string, grund: string) => rufe<{ ok: boolean }>('konto/rueckgabe', { nr, grund });
/** Stände, in denen eine Bestellung als Kauf zählt */
export const GEKAUFT = ['bezahlt', 'versendet', 'zugestellt', 'rueckgabe'];
