// Alle Inhalte der Startseite. Marke, Teile, Preise und Stimmen sind Platzhalter.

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
  zusatz?: string; // z. B. W32 L32
  zustand: number; // von 10
  bild: string;
  ar: number; // Breite / Höhe des Freistellers
  marker?: 'Neu' | 'Selten' | 'Bundle';
  breite: { wort: string; cm: number; y: number; x0: number; x1: number }; // Lage der Messlinie in % des Teils
  laenge?: number;
  bildtext: string;
}

export const TEILE: Teil[] = [
  { id: 'bomber', marke: 'Blauer USA', name: 'Nylon-Bomber Rost', preis: 229, groesse: 'L', kat: 'Jacken', zustand: 9, bild: 'p-bomber', ar: 752 / 900, marker: 'Neu', breite: { wort: 'Brust', cm: 60, y: 36, x0: 15, x1: 85 }, laenge: 68, bildtext: 'Rostfarbener Nylon-Bomber' },
  { id: 'jeans-blau', marke: 'Fendi', name: 'Jeans Straight Mid Wash', preis: 219, groesse: 'M', kat: 'Jeans', zusatz: 'W32 L32', zustand: 8, bild: 'p-jeans-blau', ar: 474 / 900, breite: { wort: 'Bund', cm: 42, y: 4, x0: 6, x1: 60 }, laenge: 106, bildtext: 'Blaue Jeans mit umgeschlagenem Saum' },
  { id: 'windbreaker', marke: 'Prada', name: 'Linea Rossa Windbreaker', preis: 389, groesse: 'M', kat: 'Jacken', zustand: 9, bild: 'p-windbreaker', ar: 743 / 900, marker: 'Selten', breite: { wort: 'Brust', cm: 59, y: 38, x0: 16, x1: 84 }, laenge: 70, bildtext: 'Bunter Windbreaker aus Nylon' },
  { id: 'denim-set', marke: 'Gucci', name: 'Denim-Bundle, 3 Teile', preis: 399, alt: 480, groesse: 'S', kat: 'Sets', zustand: 8, bild: 'p-denim-set', ar: 769 / 900, marker: 'Bundle', breite: { wort: 'Jacke, Brust', cm: 52, y: 37, x0: 37, x1: 64 }, bildtext: 'Helle Jeansjacke, Jeans und Streifenshirt als Set' },
  { id: 'jeans-schwarz', marke: 'Louis Vuitton', name: 'Raw Denim Schwarz', preis: 349, groesse: 'L', kat: 'Jeans', zusatz: 'W34 L32', zustand: 9, bild: 'p-jeans-schwarz', ar: 447 / 900, marker: 'Selten', breite: { wort: 'Bund', cm: 44, y: 4, x0: 8, x1: 62 }, laenge: 108, bildtext: 'Schwarze Jeans' },
  { id: 'strick', marke: 'Stone Island', name: 'Strick Raglan Wolle', preis: 179, groesse: 'M', kat: 'Strick', zustand: 8, bild: 'p-strick', ar: 900 / 618, breite: { wort: 'Brust', cm: 57, y: 56, x0: 24, x1: 77 }, laenge: 64, bildtext: 'Rostbrauner Strickpullover' },
  { id: 'jeans-dunkel', marke: 'C.P. Company', name: 'Jeans Indigo', preis: 129, alt: 169, groesse: 'S', kat: 'Jeans', zusatz: 'W30 L32', zustand: 9, bild: 'p-jeans-dunkel', ar: 457 / 900, breite: { wort: 'Bund', cm: 39, y: 4, x0: 6, x1: 58 }, laenge: 104, bildtext: 'Dunkelblaue Jeans' },
  { id: 'cap', marke: 'Stone Island', name: 'Trucker Cap Schwarz/Weiß', preis: 69, groesse: 'ONE', kat: 'Caps', zustand: 10, bild: 'p-cap', ar: 857 / 900, marker: 'Neu', breite: { wort: 'Umfang', cm: 58, y: 58, x0: 3, x1: 97 }, bildtext: 'Trucker Cap, vorne weiß, Schirm schwarz' },
];

export const KATEGORIEN = ['Alle', 'Jacken', 'Jeans', 'Strick', 'Sets', 'Caps'];

export const GROESSEN: { wert: Groesse | 'ALLE'; wort: string }[] = [
  { wert: 'ALLE', wort: 'Alle' },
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

export const TITELBILDER = [
  { bild: 'hero-2', text: 'Drei Männer in Jeansjacke und Daunenjacke vor einer bemalten Wand' },
  { bild: 'hero-1', text: 'Mann in bestickter Lederjacke von hinten auf einer Stadtstraße' },
];

export const VERKAUFT = [
  'Prada Linea Rossa Windbreaker, M',
  'Stone Island Crewneck, L',
  'Louis Vuitton Monogram-Schal',
  'Blauer USA Lederjacke, M',
  'Gucci Jeans, W32',
  'Fendi Zucca-Cap',
];

export const KATS = [
  { wort: 'Jeans', zahl: 23, bild: 'cat-jeans', text: 'Mann in dunkler Jeans und Lederschuhen' },
  { wort: 'Jacken', zahl: 16, bild: 'cat-jacken', text: 'Mann in brauner Lammfelljacke' },
  { wort: 'Tops & Caps', zahl: 18, bild: 'cat-strick', text: 'Frau in weißem Strickpullover vor einem Auto' },
  { wort: 'Tracksuits', zahl: 7, bild: 'cat-tracksuits', text: 'Mann in weiß-roter Trainingsjacke' },
];

export const PRUEFPUNKTE = [
  { x: 50, y: 9, wort: 'Etikett', satz: 'Eingenäht, Schrift und Naht stimmen', bild: 'nah-etikett' },
  { x: 86, y: 43, wort: 'Ärmeltasche', satz: 'Zipper läuft, Naht ist original', bild: 'nah-aermel' },
  { x: 50, y: 60, wort: 'Reißverschluss', satz: 'Metall, zieht ohne Haken', bild: 'nah-zipper' },
  { x: 89, y: 88, wort: 'Bündchen', satz: 'Fest, keine Löcher', bild: 'nah-bund' },
];

export const MARKEN = [
  ['Prada', 6], ['Stone Island', 11], ['C.P. Company', 9], ['Gucci', 8], ['Louis Vuitton', 5], ['Fendi', 4],
  ['Blauer USA', 7], ['Burberry', 6], ['Moncler', 3], ['Weitere', 5],
] as const;

export const STIMMEN = [
  { bild: 'kunde-1', sterne: 5, satz: 'Maße haben auf den Zentimeter gestimmt. Sitzt wie mein alter.', wer: 'Jonas', teil: 'C.P. Company Sweatshirt, M', wann: '24.11.' },
  { bild: 'kunde-2', sterne: 5, satz: 'Kam nach zwei Tagen. Die Prüfkarte hing am Bund.', wer: 'Anonym', teil: 'Fendi Jeans Straight, W32', wann: '22.11.' },
  { bild: 'kunde-3', sterne: 4, satz: 'Zustand 9/10 stimmt, kein Geruch. Ärmel etwas kürzer als gedacht, stand aber dabei.', wer: 'Malik', teil: 'Stone Island Overshirt, L', wann: '19.11.' },
  { bild: 'kunde-4', sterne: 5, satz: 'Drop verpasst, über WhatsApp trotzdem was bekommen. Stark.', wer: 'Emre', teil: 'Prada T-Shirt, L', wann: '17.11.' },
  { bild: 'kunde-5', sterne: 5, satz: 'Zweite Bestellung. Die Länge fällt genau auf die Schuhe.', wer: 'Finn', teil: 'Gucci Jeans Schwarz, W31', wann: '15.11.' },
  { bild: 'kunde-6', sterne: 5, satz: 'Rückgabe ging ohne Diskussion. Danach das richtige Teil gefunden.', wer: 'Sara', teil: 'Blauer USA Jacke, S', wann: '11.11.' },
];

export const FEED = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `feed-${n}`);

export const FRAGEN = [
  { f: 'Sind alle Teile original?', a: 'Ja. Wir prüfen Etikett, Nähte, Reißverschluss und Code an jedem Teil. Stimmt etwas nicht, bekommst du dein Geld zurück und wir zahlen den Versand.' },
  { f: 'Wie finde ich meine Größe?', a: 'Bei jedem Teil stehen die gemessenen Zentimeter. Leg ein Teil hin, das dir passt, miss es und vergleiche.' },
  { f: 'Wie schnell kommt meine Bestellung?', a: 'Wir verschicken innerhalb von 48 Stunden mit DHL. In Deutschland ab 150 € kostenlos, darunter 4,90 €.' },
  { f: 'Kann ich zurückschicken?', a: '14 Tage lang, ohne Begründung.' },
  { f: 'Wie funktionieren Bronze, Silber und Gold?', a: 'Dein Rang zählt von selbst mit jedem Kauf. Eine Bestellung ist ein Kauf, egal wie viele Teile drin sind. Bronze bist du ab dem ersten Besuch. Ab 2 Käufen bist du Silber und bekommst 10 % auf alles. Ab 5 Käufen bist du Gold: 10 % auf alles, 24 Stunden früher im Drop und eine Reservierung pro Drop. Der Rang gilt für jeden Drop.' },
  { f: 'Wann kommt der nächste Drop?', a: 'Jeden Freitag um 18 Uhr. Im WhatsApp-Kanal siehst du die Teile 15 Minuten früher.' },
];
