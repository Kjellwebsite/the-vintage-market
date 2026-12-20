// Verbindung des Dashboards zum Backend. Ein Aufruf holt den ganzen Stand; gerechnet wird im Browser.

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
export interface Drop {
  id: number;
  nr: number;
  titel: string;
  start: number;
  notiz: string;
  alarmGesendet: number | null;
  demo: boolean;
}
export interface Mass {
  wort: string;
  cm: number;
  y: number | null;
  x0: number | null;
  x1: number | null;
  w: number | null;
}
export interface Teil {
  nummer: number;
  id: string;
  dropId: number;
  drop: number;
  marke: string;
  name: string;
  preis: number;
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
  mass: Mass;
  laenge: number | null;
  status: 'entwurf' | 'frei' | 'verkauft';
  lage: 'entwurf' | 'frei' | 'tasche' | 'reserviert' | 'kasse' | 'verkauft';
  reihenfolge: number;
  aufrufe: number;
  angelegt: number;
  demo: boolean;
  dropStart: number;
  fotos: { bild: string; b: number; h: number; text: string }[];
  masse: { wort: string; cm: number }[];
  einkauf: number | null;
  /** bei wem das Teil reserviert ist */
  haltKunde: string | null;
  /** bis wann Sperre, Reservierung oder offene Bestellung gilt */
  bis: number | null;
  kasseNr: string | null;
}
export interface Posten {
  marke: string;
  name: string;
  preis: number;
  bezahlt: number;
  bild: string;
  id: string;
  drop: number;
  kat: string;
}
export interface Bestellung {
  nr: string;
  status: 'offen' | 'bezahlt' | 'versendet' | 'zugestellt' | 'rueckgabe' | 'erstattet' | 'storniert' | 'klaerung';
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
  rueckgabeGrund: string;
  erstattet: number | null;
  test: boolean;
  demo: boolean;
  kunde: number;
  posten: Posten[];
}
export interface Kunde {
  id: number;
  mail: string;
  name: string;
  gutschrift: number;
  angelegt: number;
  demo: boolean;
  bestellungen: number;
  kaeufe: number;
  stufe: number;
  umsatz: number;
  letzter: number | null;
}
export interface Alles {
  jetzt: number;
  konfig: { zahlung: 'test' | 'stripe'; mailAn: boolean; entwurf: boolean; demo: boolean; ownerMail: boolean };
  regeln: Regeln;
  drops: Drop[];
  teile: Teil[];
  bestellungen: Bestellung[];
  kunden: Kunde[];
  reservierungen: { kunde: number; drop: number; teil: string | null; bis: number; angelegt: number; teilStatus: string | null }[];
  alarm: { mail: string; bestaetigt: boolean; angelegt: number; demo: boolean }[];
  post: { an: string; betreff: string; text: string; art: string; angelegt: number; gesendet: number | null; fehler: string | null }[];
  besuche: { tag: string; zahl: number }[];
}

export class Fehler extends Error {
  constructor(
    public text: string,
    public status: number,
    public feld?: string,
  ) {
    super(text);
  }
}

async function rufe<T>(pfad: string, init?: RequestInit): Promise<T> {
  let a: Response;
  try {
    a = await fetch(`/api/owner/${pfad}`, { credentials: 'same-origin', ...init });
  } catch {
    throw new Fehler('Keine Verbindung zum Server.', 0);
  }
  let v: Record<string, unknown> = {};
  try {
    v = await a.json();
  } catch {
    /* leere Antwort */
  }
  if (!a.ok) throw new Fehler(typeof v.fehler === 'string' ? v.fehler : 'Das hat nicht geklappt.', a.status, typeof v.feld === 'string' ? v.feld : undefined);
  return v as T;
}
const sende = <T = { ok: boolean }>(pfad: string, daten: unknown) => rufe<T>(pfad, { method: 'POST', headers: { 'content-type': 'application/json', 'x-tvm': '1' }, body: JSON.stringify(daten) });

export const holeAlles = () => rufe<Alles>('alles');
export const anmelden = (passwort: string) => sende('anmelden', { passwort });
export const abmelden = () => sende('abmelden', {});
export const speichereDrop = (d: { id?: number; nr: number; titel: string; start: number; notiz: string }) => sende('drop', d);
export const entferneDrop = (id: number) => sende('drop/weg', { id });
export const speichereTeil = (t: Record<string, unknown>) => sende<{ ok: boolean; id: string }>('teil', t);
export const entferneTeil = (nummer: number) => sende('teil/weg', { nummer });
export const aendereBestellung = (d: { nr: string; aktion: 'versendet' | 'zugestellt' | 'erstattet' | 'storniert' | 'sendung'; sendung?: string; zurueck?: boolean }) => sende('bestellung', d);
export const aendereKunde = (id: number, gutschrift: number) => sende('kunde', { id, gutschrift });
export const speichereRegeln = (r: Partial<Regeln>) => sende('regeln', r);
export const sendeAlarm = (nr: number, nochmal = false) => sende<{ ok: boolean; mails: number }>('alarm-senden', { nr, nochmal });
export const entferneDemo = () => sende('demo-weg', {});
export const entferneTest = () => sende<{ ok: boolean; entfernt: number }>('test-weg', {});
export const ladeBild = (daten: Blob) => rufe<{ pfad: string }>('bild', { method: 'POST', headers: { 'content-type': daten.type || 'application/octet-stream', 'x-tvm': '1' }, body: daten });
