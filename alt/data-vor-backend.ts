// Alle Inhalte der Startseite. Preise, Maße und Bestand sind Platzhalter; die Fotos sind Kjells Ware.

export const MARKE = 'The Vintage Market';
export const FREI_AB = 150; // Versand kostenlos ab (Euro)

export type Groesse = 'S' | 'M' | 'L' | 'XL' | 'ONE';

export interface Teil {
  id: string;
  marke: string;
  name: string;
  preis: number;
  alt?: number; // alter Preis
  groesse: Groesse;
  kat: string; // Kategorie für den Filter
  zusatz?: string;
  zustand: number; // von 10
  bild: string;
  marker?: 'Neu' | 'Selten' | 'Bundle';
  // Lage der Messlinie in % des Freistellers, w = Neigung in Grad (liegende Teile)
  breite: { wort: string; cm: number; y: number; x0: number; x1: number; w?: number };
  laenge?: number;
  bildtext: string;
}

// Breite und Höhe der großen Web-Fassung; die kleine hat 520 px an der langen Kante
export const BILDER: Record<string, { b: number; h: number }> = {
  softshell: { b: 783, h: 1000 },
  pirelli: { b: 704, h: 1000 },
  kapuze: { b: 716, h: 1000 },
  goggle: { b: 795, h: 1000 },
  keepall: { b: 974, h: 841 },
  'stone-grau': { b: 535, h: 1000 },
  'stone-paar': { b: 978, h: 1000 },
};

export const TEILE: Teil[] = [
  { id: 'pirelli', marke: 'Prada', name: 'Luna Rossa Pirelli Jacke', preis: 349, groesse: 'M', kat: 'Jacken', zustand: 9, bild: 'pirelli', marker: 'Selten', breite: { wort: 'Brust', cm: 56, y: 52, x0: 14, x1: 86 }, laenge: 66, bildtext: 'Graue Prada-Jacke mit Luna-Rossa- und Pirelli-Logo' },
  { id: 'softshell', marke: 'C.P. Company', name: 'Goggle Softshell Navy', preis: 189, groesse: 'M', kat: 'Jacken', zustand: 9, bild: 'softshell', marker: 'Neu', breite: { wort: 'Brust', cm: 57, y: 50, x0: 22, x1: 72, w: 12 }, laenge: 67, bildtext: 'Dunkelblaue Softshell-Jacke mit Goggle-Kapuze' },
  { id: 'keepall', marke: 'Louis Vuitton', name: 'Keepall 50 Monogram', preis: 749, groesse: 'ONE', kat: 'Taschen', zustand: 8, bild: 'keepall', marker: 'Selten', breite: { wort: 'Länge', cm: 50, y: 30, x0: 8, x1: 92, w: 24 }, bildtext: 'Braune Reisetasche mit Monogram-Muster und hellen Ledergriffen' },
  { id: 'kapuze', marke: 'Prada', name: 'Luna Rossa Kapuzenjacke', preis: 289, groesse: 'L', kat: 'Jacken', zustand: 9, bild: 'kapuze', breite: { wort: 'Brust', cm: 58, y: 47, x0: 12, x1: 80, w: -12 }, laenge: 68, bildtext: 'Hellgraue Prada-Kapuzenjacke mit Luna-Rossa-Logo' },
  { id: 'goggle', marke: 'C.P. Company', name: 'Goggle Daunen-Set, Weste und Jacke', preis: 329, alt: 390, groesse: 'S', kat: 'Westen', zustand: 8, bild: 'goggle', marker: 'Bundle', breite: { wort: 'Weste, Brust', cm: 52, y: 62, x0: 6, x1: 53 }, bildtext: 'Bordeauxrote Daunenweste vor einer dunkelblauen Daunenjacke, beide mit Goggle-Kapuze' },
  { id: 'stone-grau', marke: 'Stone Island', name: 'Membrana Kapuzenjacke Grau', preis: 259, groesse: 'L', kat: 'Jacken', zustand: 9, bild: 'stone-grau', breite: { wort: 'Brust', cm: 60, y: 45, x0: 8, x1: 70 }, laenge: 70, bildtext: 'Graue Stone-Island-Jacke am Bügel, Kompass-Badge am Ärmel' },
];

export const KATEGORIEN = ['Alle', 'Jacken', 'Westen', 'Taschen'];

export const GROESSEN: { wert: Groesse | 'ALLE'; wort: string }[] = [
  { wert: 'ALLE', wort: 'Alle Größen' },
  { wert: 'S', wort: 'S' },
  { wert: 'M', wort: 'M' },
  { wert: 'L', wort: 'L' },
  { wert: 'XL', wort: 'XL' },
];

export const BAND = [
  'Drop 14 läuft: noch <b data-rest>41</b> von 64 Teilen',
  'Jedes Teil gibt es einmal',
  'Neuer Drop jeden Freitag um 18 Uhr',
  'Versand in 48 Stunden',
  'Ab 150 € kostenlos in DE',
  'Original oder Geld zurück',
  '14 Tage Rückgabe',
];

// Kategorien mit Beispielfotos (Unsplash, freie Lizenz). Platzhalter, bis eigene Tragefotos da sind.
export const KATS = [
  { wort: 'Jacken', kat: 'Jacken', bild: 'k-jacken', text: 'Mann mit Sonnenbrille in weißer Funktionsjacke' },
  { wort: 'Westen', kat: 'Westen', bild: 'k-westen', text: 'Mann in olivgrüner Steppweste über hellem Hoodie' },
  { wort: 'Taschen', kat: 'Taschen', bild: 'k-taschen', text: 'Braune Reisetasche aus Leder, über die Schulter getragen' },
];

export const MARKEN = ['Prada', 'Stone Island', 'C.P. Company', 'Louis Vuitton', 'Gucci', 'Fendi', 'Blauer USA', 'Moncler', 'Burberry'];

// Prüfpunkte auf der Prada-Jacke, Lage in % des Freistellers
export const PRUEFPUNKTE = [
  { x: 50, y: 13, wort: 'Etikett', satz: 'Eingenäht, Schrift und Naht stimmen mit dem Original überein.' },
  { x: 16, y: 42, wort: 'Druck', satz: 'Scharf, nicht rissig, sitzt an der richtigen Stelle.' },
  { x: 49, y: 63, wort: 'Reißverschluss', satz: 'Läuft ohne Haken, Zipper trägt die richtige Prägung.' },
  { x: 72, y: 88, wort: 'Bündchen', satz: 'Fest, keine Löcher, Streifen in den Originalfarben.' },
];

export const FRAGEN = [
  { f: 'Sind alle Teile original?', a: 'Ja. Wir prüfen Etikett, Nähte, Reißverschluss und Code an jedem Teil. Stimmt etwas nicht, bekommst du dein Geld zurück und wir zahlen den Versand.' },
  { f: 'Wie finde ich meine Größe?', a: 'Bei jedem Teil stehen die gemessenen Zentimeter. Leg ein Teil hin, das dir passt, miss die Brust und trag die Zahl bei „Mein Maß“ ein. Dann steht an jedem Teil, wie es im Vergleich sitzt.' },
  { f: 'Wie schnell kommt meine Bestellung?', a: 'Wir verschicken innerhalb von 48 Stunden mit DHL. In Deutschland ab 150 € kostenlos, darunter 4,90 €.' },
  { f: 'Kann ich zurückschicken?', a: '14 Tage lang, ohne Begründung.' },
  { f: 'Wie funktionieren Bronze, Silber und Gold?', a: 'Dein Rang zählt von selbst mit jedem Kauf. Eine Bestellung ist ein Kauf, egal wie viele Teile drin sind. Bronze bist du ab dem ersten Besuch. Ab 2 Käufen bist du Silber und bekommst 10 % auf alles. Ab 5 Käufen bist du Gold: 10 % auf alles, 24 Stunden früher im Drop und eine Reservierung pro Drop. Der Rang gilt für jeden Drop.' },
  { f: 'Wann kommt der nächste Drop?', a: 'Jeden Freitag um 18 Uhr. Wer Gold ist, kommt schon am Donnerstag um 18 Uhr rein.' },
];
