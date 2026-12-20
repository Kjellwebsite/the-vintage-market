// Feste Inhalte der Startseite. Teile, Preise, Bestand und Regeln kommen aus dem Backend (src/api.ts).
import type { Regeln } from './api';

export const MARKE = 'The Vintage Market';

// Reihenfolge der Größen im Filter
export const GROESSEN = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];

// Kategorien mit Kjells echten Fotos (12.12.2026, tools/katbilder2.mjs); die Unsplash-Platzhalter (k-*) sind abgelöst.
// kat 'Alle' öffnet den ganzen Katalog.
export const KATS = [
  { wort: 'Jacken', kat: 'Jacken', bild: 'kat-jacken', text: 'Weißer Stone-Island-Daunenparka auf Beton' },
  { wort: 'Pullover', kat: 'Pullover', bild: 'kat-pullover', text: 'Olivbrauner C.P.-Company-Hoodie mit Nylon-Tasche auf Beton' },
  { wort: 'Taschen', kat: 'Taschen', bild: 'kat-taschen', text: 'Louis-Vuitton-Reisetasche Keepall auf einer Bank' },
  { wort: 'Alle Teile', kat: 'Alle', bild: 'kat-alle', text: 'Schwarze C.P.-Company-Daunenjacke, darauf Prada-Sneaker in der Hand' },
];

export const MARKEN = ['Prada', 'Stone Island', 'C.P. Company', 'Louis Vuitton', 'Gucci', 'Fendi', 'Blauer USA', 'Moncler', 'Burberry'];

// Prüfpunkte auf der Prada-Jacke, Lage in % des Freistellers
export const PRUEFPUNKTE = [
  { x: 50, y: 13, wort: 'Etikett', satz: 'Eingenäht, Schrift und Naht stimmen mit dem Original überein.' },
  { x: 16, y: 42, wort: 'Druck', satz: 'Scharf, nicht rissig, sitzt an der richtigen Stelle.' },
  { x: 49, y: 63, wort: 'Reißverschluss', satz: 'Läuft ohne Haken, Zipper trägt die richtige Prägung.' },
  { x: 72, y: 88, wort: 'Bündchen', satz: 'Fest, keine Löcher, Streifen in den Originalfarben.' },
];

const geld = (cent: number) => `${(cent / 100).toLocaleString('de-DE', cent % 100 ? { minimumFractionDigits: 2 } : {})} €`;
const kauf = (n: number) => `${n} ${n === 1 ? 'Kauf' : 'Käufen'}`;

export function fragen(r: Regeln) {
  const frueh = r.frueherStunden === 24 ? 'schon am Donnerstag um 18 Uhr' : `${r.frueherStunden} Stunden früher`;
  return [
    { f: 'Sind alle Teile original?', a: 'Ja. Wir prüfen Etikett, Nähte, Reißverschluss und Code an jedem Teil. Stimmt etwas nicht, bekommst du dein Geld zurück und wir zahlen den Versand.' },
    { f: 'Wie finde ich meine Größe?', a: 'Bei jedem Teil stehen die gemessenen Zentimeter. Leg ein Teil hin, das dir passt, miss die Brust und trag die Zahl bei „Mein Maß“ ein. Dann steht an jedem Teil, wie es im Vergleich sitzt.' },
    { f: 'Wie schnell kommt meine Bestellung?', a: `Wir verschicken innerhalb von 48 Stunden mit DHL. In Deutschland ab ${geld(r.freiAb)} kostenlos, darunter ${geld(r.versand)}. In andere EU-Länder ${geld(r.versandEu)}.` },
    { f: 'Kann ich zurückschicken?', a: '14 Tage lang, ohne Begründung.' },
    {
      f: 'Wie funktionieren Bronze, Silber und Gold?',
      a: `Dein Rang zählt von selbst mit jedem Kauf, sobald du mit deiner E-Mail-Adresse angemeldet bist. Eine Bestellung ist ein Kauf, egal wie viele Teile drin sind. Bronze bist du ab dem ersten Besuch. Ab ${kauf(r.silberAb)} bist du Silber und bekommst ${r.rabatt} % auf alles. Ab ${kauf(r.goldAb)} bist du Gold: ${r.rabatt} % auf alles, ${r.frueherStunden} Stunden früher im Drop und eine Reservierung pro Drop. Der Rang gilt für jeden Drop.`,
    },
    { f: 'Wie lange hält eine Reservierung?', a: `${r.reservStunden} Stunden. So lange kann niemand sonst das Teil kaufen. Du kannst sie auf ein anderes Teil umlegen, die Frist läuft dabei weiter. Pro Drop gibt es eine.` },
    { f: 'Wann kommt der nächste Drop?', a: `Jeden Freitag um 18 Uhr. Wer Gold ist, kommt ${frueh} rein.` },
  ];
}
