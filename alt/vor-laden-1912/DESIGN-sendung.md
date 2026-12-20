---
name: The Vintage Market
description: Geprüfte Designer-Stücke aus zweiter Hand, jeden Freitag ein nummerierter Drop. Startseite in der Fassung „Sendung“.
colors:
  thermo-schwarz: "#0b0b0b"
  thermopapier: "#ffffff"
  kachel: "#efeeeb"
  leise: "#5e5e5e"
  fuge: "#d4d4d0"
  leise-invers: "#bdbdbd"
  knopf-druck: "#2a2a2a"
  platzhalter: "#737373"
  beton: "#79736a"
typography:
  drop-nummer:
    fontFamily: "Archivo, Helvetica Neue, Helvetica, Arial, sans-serif"
    fontSize: "clamp(6.5rem, 8.6vw, 8.75rem)"
    fontWeight: 800
    lineHeight: 0.76
    letterSpacing: "-0.04em"
    fontFeature: "tnum"
  uhr:
    fontFamily: "Archivo, Helvetica Neue, Helvetica, Arial, sans-serif"
    fontSize: "clamp(2.75rem, 4.2vw, 4.25rem)"
    fontWeight: 800
    lineHeight: 0.92
    letterSpacing: "-0.04em"
    fontFeature: "tnum"
  headline:
    fontFamily: "Archivo, Helvetica Neue, Helvetica, Arial, sans-serif"
    fontSize: "clamp(2.25rem, 4.2vw, 3.75rem)"
    fontWeight: 800
    lineHeight: 0.95
    letterSpacing: "-0.035em"
  title:
    fontFamily: "Archivo, Helvetica Neue, Helvetica, Arial, sans-serif"
    fontSize: "clamp(1.875rem, 2.6vw, 2.5rem)"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "-0.035em"
  etikett-kopf:
    fontFamily: "Archivo, Helvetica Neue, Helvetica, Arial, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 700
    lineHeight: 1.2
  feld-wert:
    fontFamily: "Archivo, Helvetica Neue, Helvetica, Arial, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 700
    lineHeight: 1.2
    fontFeature: "tnum"
  feld-name:
    fontFamily: "Archivo, Helvetica Neue, Helvetica, Arial, sans-serif"
    fontSize: "0.6875rem"
    fontWeight: 500
    lineHeight: 1.2
  body:
    fontFamily: "Archivo, Helvetica Neue, Helvetica, Arial, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.5
  knopf:
    fontFamily: "Archivo, Helvetica Neue, Helvetica, Arial, sans-serif"
    fontSize: "1rem"
    fontWeight: 700
    lineHeight: 1
  code:
    fontFamily: "ui-monospace, SF Mono, SFMono-Regular, Menlo, Consolas, monospace"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1
    letterSpacing: "0.06em"
rounded:
  none: "0px"
spacing:
  etikett: "18px"
  etikett-handy: "14px"
  rand: "clamp(18px, 4vw, 56px)"
  abschnitt: "clamp(88px, 9vw, 148px)"
  abschnitt-handy: "72px"
components:
  etikett:
    backgroundColor: "{colors.thermopapier}"
    textColor: "{colors.thermo-schwarz}"
    rounded: "{rounded.none}"
  etikett-knopf:
    backgroundColor: "{colors.thermo-schwarz}"
    textColor: "{colors.thermopapier}"
    typography: "{typography.knopf}"
    rounded: "{rounded.none}"
    padding: "0 18px"
    height: "56px"
  etikett-knopf-hover:
    backgroundColor: "{colors.knopf-druck}"
    textColor: "{colors.thermopapier}"
  lieferschein-zeile:
    backgroundColor: "{colors.thermopapier}"
    textColor: "{colors.thermo-schwarz}"
    padding: "5px 18px"
    height: "54px"
  lieferschein-zeile-hover:
    backgroundColor: "{colors.thermo-schwarz}"
    textColor: "{colors.thermopapier}"
  ware-etikett:
    backgroundColor: "{colors.thermopapier}"
    textColor: "{colors.thermo-schwarz}"
    rounded: "{rounded.none}"
    padding: "11px 12px 10px"
  ware-etikett-hover:
    backgroundColor: "{colors.thermo-schwarz}"
    textColor: "{colors.thermopapier}"
  filter-chip:
    backgroundColor: "transparent"
    textColor: "{colors.thermo-schwarz}"
    rounded: "{rounded.none}"
    padding: "0 12px"
    height: "36px"
  filter-chip-hover:
    backgroundColor: "{colors.kachel}"
    textColor: "{colors.thermo-schwarz}"
  filter-chip-gewaehlt:
    backgroundColor: "{colors.thermo-schwarz}"
    textColor: "{colors.thermopapier}"
  empfaenger-feld:
    backgroundColor: "{colors.thermopapier}"
    textColor: "{colors.thermo-schwarz}"
    rounded: "{rounded.none}"
    padding: "0 14px"
    height: "52px"
  pruefpunkt:
    backgroundColor: "{colors.thermo-schwarz}"
    textColor: "{colors.thermopapier}"
    size: "30px"
  pruefpunkt-an:
    backgroundColor: "{colors.thermopapier}"
    textColor: "{colors.thermo-schwarz}"
---

# Design System: The Vintage Market

> Geltungsbereich: nur die Startseite (`index.html`) in der Fassung „Sendung“, gebaut am 19.12.2026, Stilblatt `src/sendung.css` (lädt als letztes über `src/edel-start.css`). Die Unterseiten (Teil, Kasse, Konto, Owner-Dashboard) tragen noch die vorige Fassung (`src/edel.css`, darunter `src/style.css` mit Kobalt-Akzent und Rundungen) und sind hier **nicht** beschrieben. Wer eine Unterseite umbaut, übernimmt dieses System, nicht die dortigen Werte. Die deutschen Notizen für Kjell stehen weiter in `design-system.md`.

## Overview

**Creative North Star: „Die Sendung“**

Die Seite ist eine Sendung. Jeder Baustein, der etwas sagt, ist ein Thermo-Versandetikett: weißes Papier, schwarzer Druck, harte Ecken, Feldlinien, ein echter Strichcode. Diese Etiketten kleben auf Kjells eigenen Fotos (Betonrampe, Graffitiwand) und auf der Ware selbst. Das Drop-Etikett trägt die riesige Drop-Nummer, der Lieferschein listet den Drop Zeile für Zeile, jedes Teil hat sein eigenes Etikett mit Größe, gemessenen Zentimetern, 1/1 und Code, der Prüfschein verbindet seine vier Stellen mit Linien zum Teil, und das letzte Etikett ist die nächste Sendung, auf der man selbst Empfänger wird.

Es gibt keine Akzentfarbe. Zustand wird durch Umkehrung gezeigt: Was gewählt, berührt oder aktiv ist, wird zum schwarzen Block mit weißer Schrift. Die Farbe auf der Seite kommt ausschließlich aus den Fotos und der Ware. Der Rahmen ist hart (Etiketten, Linien, Blöcke), die Ware bleibt weich (Freisteller mit weichem Schatten auf heller Kachel).

Die Dichte ist die eines Versandscheins: kleine, klare Felder, große Ziffern als Material, viel Weißraum zwischen den Abschnitten. Abgelehnte Looks des Inhabers gelten als Gegenbilder: Rot als Akzent, Pistaziengrün, Pastell, Pillenformen, Creme, Bodoni-Kursive, kleine gesperrte Versalzeilen, Deko-Linien, eine breite Anybody-Wortmarke, ein Etikett als Logo, fremde Stockfotos oder Schwarzweißfotos von Menschen.

**Key Characteristics:**
- Thermo-Schwarz auf Thermopapier-Weiß, keine Akzentfarbe; Farbe nur aus Fotos und Ware.
- „Aktiv“ heißt invertiert: weiße Schrift auf schwarzem Block.
- Jede Aussage sitzt auf einem Etikett mit Kopfzeile, Feldern, Strichcode und Knopfblock.
- Archivo 800 für Nummern, Uhr und Titel; Archivo 500 bis 700 für Felder; Systemmono nur für Codes und Zentimeter.
- Null Rundung überall; Linien nur als Etikettstruktur (2 px Trennung, 1,5 px Feldfuge).
- Weiche Papierschatten unter Etiketten, weiche Fallschatten unter Freistellern, nie harte Versatzschatten.

## Colors

Zwei Druckfarben, eine helle Kachel für die Ware und zwei Grautöne für leise Schrift und Fugen; alles andere bringen die Fotos mit.

### Primary
- **Thermo-Schwarz** (thermo-schwarz): Druckfarbe für Schrift, Strichcodes, Feldlinien, Knopfblöcke und jeden invertierten Zustand. Auch Fokusrahmen, Textauswahl, Scrollbalken und Schreibmarke.

### Neutral
- **Thermopapier** (thermopapier): Grund jedes Etiketts und der Seite; Schriftfarbe auf schwarzen Blöcken.
- **Ware-Kachel** (kachel): heller, leicht warmer Grund hinter Freistellern (Teil-Bild, Minibild im Lieferschein, Prüfbühne, Nahaufnahmen, Vorschau im Titel). Nie Grund eines Etiketts.
- **Leiser Druck** (leise): Feldnamen, Unterzeilen, Fließtext, Positionsnummern, verkaufte Preise. Auf Weiß gut lesbar (etwa 6,4 : 1).
- **Fuge** (fuge): einzige Haarlinie, nur zwischen den Zeilen des Lieferscheins.
- **Leiser Druck invers** (leise-invers): Unterzeilen und Feldnamen auf schwarzem Block.
- **Knopfdruck** (knopf-druck): Hover des schwarzen Knopfblocks, der schon invertiert ist.
- **Platzhalter** (platzhalter): Platzhaltertext im Empfängerfeld.
- **Beton** (beton): Ladefarbe hinter den Fotos, bis das Bild steht. Nie als Flächenfarbe gestalten.

### Named Rules
**The Umkehr-Rule.** Es gibt keine Akzentfarbe. Gewählt, berührt, aktiv oder geprüft heißt: schwarzer Block, weiße Schrift, und alle Linien und Striche darin werden weiß.

**The Farbe-kommt-vom-Foto-Rule.** Farbige Flächen, Verläufe oder Markenfarben gibt es nicht. Wenn auf der Seite Farbe steht, stammt sie aus Kjells Fotos oder aus dem Teil.

## Typography

**Display Font:** Archivo (mit Helvetica Neue, Helvetica, Arial), lokal gehostete variable Datei, 100 bis 900
**Body Font:** Archivo
**Label/Mono Font:** Systemmono (ui-monospace, SF Mono, Menlo, Consolas)

**Character:** Eine nüchterne Grotesk in zwei Lagen: sehr fett und eng für Nummern und Titel, die wie gedruckte Ziffern auf dem Etikett stehen, und mittelfett klein für die Felder. Das Mono ist der Drucker selbst und spricht nur, wo eine Maschine spricht.

### Hierarchy
- **Drop-Nummer** (800, drop-nummer, Zeilenhöhe 0,76, Tabellenziffern): nur die Nummer auf dem Drop-Etikett; am Handy fest 7 rem.
- **Uhr** (800, uhr, Zeilenhöhe 0,92, Tabellenziffern): die vier Felder des Countdowns; am Handy 2,5 rem. Nur die Ziffer, die sich ändert, läuft kurz in fünf Schritten von oben ein, wie Papier aus dem Drucker.
- **Headline** (800, headline, Zeilenhöhe 0,95): Abschnittstitel „Im Laden“, „Im Detail“, „Fragen“; frei auf der Seite, nicht auf einem Etikett.
- **Title** (800, title, Zeilenhöhe 1): Titel auf einem Etikett (Prüfschein); das Ende-Etikett nutzt dieselbe Lage etwas kleiner.
- **Etikett-Kopf** (700, 13 px): Kopfzeile jedes Etiketts, links Absender oder Name, rechts in 500 die Angabe. Normale Schreibung.
- **Feld-Wert** (700, 15 px, Tabellenziffern): Werte in den Feldern, Markennamen, Preise (Preise und Marken auf der Ware in 800).
- **Feld-Name** (500, 11 px, leiser Druck): Name über jedem Feldwert. Normale Schreibung, keine Sperrung.
- **Body** (400, 15 px, Zeilenhöhe 1,5, leiser Druck): Sätze unter Titeln und Antworten, 46 bis 62 Zeichen breit.
- **Knopf** (700, 16 px): Schrift im schwarzen Knopfblock.
- **Code** (Mono 500, 12 px, Sperrung 0,06 em): Klarschrift unter dem Strichcode, Positionsnummern im Lieferschein, gemessene Zentimeter auf der Ware.

### Named Rules
**The Drucker-spricht-Mono-Rule.** Mono steht nur bei Codes, Positionsnummern und gemessenen Zentimetern. Namen, Größen, Preise und Sätze sind Archivo.

**The Normalschreibung-Rule.** Alles steht in normaler Schreibung. Feldnamen sind klein und leise, aber nie Versalien, nie gesperrt.

## Layout

Ränder seitlich über `rand` (18 bis 56 px), Abschnittsabstand oben und unten über `abschnitt` (88 bis 148 px, am Handy 72 px), Innenabstand jedes Etiketts über `etikett` (18 px, am Handy 14 px). Jeder Abschnitt beginnt mit einer 2 px schwarzen Linie über die volle Breite.

- **Titel:** Kjells Betonfoto randlos, mindestens bildschirmhoch (mind. 760 px). Unten links das Drop-Etikett (höchstens 440 px, 34 vw), unten rechts der Lieferschein (höchstens 560 px, 42 vw), beide 24 bis 48 px vom Rand. Ein Verlauf oben hält die Navigation lesbar; über dem Foto ist der Kopf weiß und wird schwarz, sobald er festsitzt oder die Vorschau ein Teil auf heller Kachel zeigt. Am Handy steht das Foto oben, beide Etiketten folgen untereinander mit 14 px Rand.
- **Im Laden:** Titel, ein Satz, Filterleiste zwischen 2 px und 1,5 px Linie, darunter das Warenraster (am Desktop vier Spalten, Zeilenabstand 44 bis 64 px, Spaltenabstand 12 bis 18 px; am Handy zwei Spalten mit 2 px Abstand). Das Ende-Etikett füllt die letzte Reihe.
- **Geprüft:** Prüfbühne links (Teil auf Kachel, bis 880 px hoch), Prüfschein rechts (höchstens 500 px); Linien führen von den nummerierten Stellen zum Schein. Am Handy überlappt der Schein die Bühne um 40 px, die Linien entfallen.
- **Im Detail:** vier Nahaufnahmen im Raster (erstes Bild 2 × 2, viertes 2 × 1), je mit einem kleinen Zettel; am Handy eine Wischreihe mit Einrasten, 80 vw je Bild.
- **Drop-Alarm:** zweites Foto randlos, mindestens bildschirmhoch, das Etikett der nächsten Sendung (höchstens 540 px) links darauf.
- **Fragen:** Titel links (ein Drittel), Liste rechts (zwei Drittel); am Handy untereinander.
- Umbrüche: 1180 px (Positionsspalte im Lieferschein entfällt), 900 px (Handy-Anordnung, kleinere Abstände), 760 px (Raster zweispaltig, Etiketten verdichtet).

## Elevation & Depth

Tiefe entsteht nur aus dem Bild eines aufgeklebten Papiers: Etiketten werfen einen kurzen, weichen Schatten auf Foto oder Kachel, Freisteller einen weichen Fallschatten auf ihre Kachel. Alles innerhalb eines Etiketts ist flach. Der festsitzende Kopf bekommt statt eines Schattens eine 2 px Linie unten.

### Shadow Vocabulary
- **Aufgeklebt** (`box-shadow: 0 0 0 1px rgba(0,0,0,.05), 0 1px 2px rgba(0,0,0,.2), 0 6px 14px -6px rgba(0,0,0,.32)`): jedes große Etikett (Drop, Lieferschein, Prüfschein, Alarm, Ende).
- **Aufgeklebt klein** (`box-shadow: 0 0 0 1px rgba(0,0,0,.05), 0 1px 2px rgba(0,0,0,.16), 0 5px 12px -6px rgba(0,0,0,.26)`): das Etikett an jedem Teil.
- **Zettel** (`box-shadow: 0 1px 1px rgba(0,0,0,.12), 0 14px 28px -14px rgba(0,0,0,.5)`): der kleine Zettel auf einer Nahaufnahme.
- **Ware** (`filter: drop-shadow(0 14px 14px rgba(0,0,0,.13)) drop-shadow(0 2px 3px rgba(0,0,0,.07))`): Freisteller im Raster; auf der Prüfbühne und in der Vorschau dieselbe Form, größer.

### Named Rules
**The Papier-auf-Beton-Rule.** Ein Schatten zeigt nur, dass Papier auf etwas klebt. Keine harten Versatzschatten, keine schwebenden Karten, keine Schatten innerhalb eines Etiketts.

## Shapes

Null Rundung an allem: Etiketten, Knöpfe, Felder, Filter, Mengenzähler, Prüfpunkte, Eingabe. Linien sind Struktur des Etiketts, nie Schmuck: 2 px schwarz trennt Kopf, Nummer, Felder und Knopf; 1,5 px schwarz ist die Fuge zwischen Feldern und Zeilen; die graue Haarlinie gibt es nur zwischen Lieferscheinzeilen. Der Strichcode ist echt (Code 128, Zeichensatz B, aus Drop- oder Teilnummer erzeugt), randscharf gezeichnet und füllt die Etikettbreite. Pfeile sind feine Strichsymbole (1,8 px), die sich beim Überfahren 3 px in ihre Richtung schieben.

## Components

### Etikett (Signatur)
Der Grundbaustein. Weißes Papier, Aufgeklebt-Schatten, keine Rundung. Aufbau von oben: **Kopfzeile** (Etikett-Kopf, links Absender, rechts Angabe, 2 px Linie darunter), **Inhalt** (Drop-Nummer, Titel, Liste oder Uhr), **Felder** (zwei bis vier Spalten mit 1,5 px Fugen, Feld-Name über Feld-Wert, 2 px Linie), **Strichcode** (44 px hoch, Klarschrift in Mono darunter), **Knopfblock** (schwarz, volle Breite). Teile, die fehlen, fallen weg; die Reihenfolge bleibt.

### Buttons
- **Shape:** eckig (0 px).
- **Primary (Knopfblock):** Thermo-Schwarz, weiße Schrift (Knopf), mindestens 56 px hoch (im Alarm 52 px, am Handy im Ende-Etikett 48 px), Text links, Pfeil rechts.
- **Hover / Focus:** Grund wechselt zu Knopfdruck, der Pfeil rückt 3 px vor. Fokus überall: 2 px schwarzer Rahmen mit 3 px Abstand.
- **Zeilenknopf („Alles im Laden“):** weiß, 2 px Linie oben, Text 700, Zahl rechts in 500; beim Überfahren invertiert.

### Chips (Filter)
- **Style:** ohne Rahmen, 36 px hoch, 14 px Schrift 600. Größen tragen eine 1,5 px Innenkontur, „Mein Maß“ eine 2 px Innenkontur.
- **State:** Überfahren legt die Ware-Kachel unter; gewählt (`aria-pressed`) oder geöffnet ist invertiert. Am Handy scrollt die Kategoriereihe seitlich.

### Cards / Containers (Ware mit Etikett)
- **Corner Style:** eckig.
- **Background:** Freisteller auf Ware-Kachel; darunter klebt das Etikett 24 px in das Bild hinein, 10 px eingerückt (am Handy 18 px und 6 px).
- **Shadow Strategy:** Aufgeklebt klein; Ware-Schatten unter dem Teil.
- **Inhalt:** Marke (800) und Name (leise) links, Preis (800, Tabellenziffern) rechts, darunter Felder Größe / gemessene Zentimeter / Stück 1/1, darunter Strichcode 22 px hoch mit Klarschrift „TVM 015 · teil-id“.
- **Hover (nur mit Maus):** das ganze Etikett invertiert, Linien und Striche werden weiß, das Teil hebt sich leicht (2 %, Maßstab 1,03).

### Inputs / Fields
- **Style:** Empfängerfeld und Knopf teilen sich einen 2 px schwarzen Rahmen, 52 px hoch, Schrift 600 16 px; Feld-Name „Empfänger“ darüber. Am Handy steht der Knopf unter dem Feld.
- **Focus:** der gemeinsame Rahmen bekommt den 2 px Fokusrahmen mit 3 px Abstand.
- **Error / OK:** der Hinweis darunter wechselt von leise zu Thermo-Schwarz 600; keine Signalfarbe.

### Navigation
- **Style:** Archivo 600, Drop / Geprüft / Fragen links, Drop-Alarm, Konto und Tasche rechts, das Chrom-3D-Logo dreht klein in der Mitte. Der Taschenzähler ist ein 20 px schwarzes Quadrat mit weißer Zahl.
- **Über dem Foto:** Schrift weiß, Zähler weiß mit schwarzer Zahl. Festsitzend: weiß mit 2 px Linie unten.
- **Fuß:** Links 500, beim Überfahren 2 px Unterstreichung mit 5 px Abstand.

### Lieferschein
Zweites Etikett im Titel. Sieben Zeilen am Desktop (Position in Mono, 44 px Minibild auf Kachel, Marke und Name, Größe, Preis), Haarlinie dazwischen, 54 px hoch. Überfahren invertiert die Zeile und zeigt das Teil groß auf der Fotofläche. Verkaufte Teile: Marke und Bild auf 45 %, Preis leise 500.

### Prüfschein mit Prüfpunkten
Nummerierte 30 px Quadrate (schwarz, weiße Ziffer, 3 px weißer Kranz) sitzen auf dem Teil; 1,5 px Linien zeichnen sich beim Erreichen nacheinander zum Schein (1,2 s). Aktive Stelle: Punkt invertiert, Linie 3 px, Zeile im Schein invertiert. Jede Zeile trägt Nummer, Titel, Satz und einen Haken.

### Countdown
Vier Felder mit 1,5 px Fugen im Alarm-Etikett, darunter Termin (700), Empfängerfeld, Hinweis und Strichcode der nächsten Sendung.

## Do's and Don'ts

### Do:
- **Do** jede neue Aussage auf der Startseite als Etikett bauen: Kopfzeile, Inhalt, Felder, Strichcode, Knopfblock, in dieser Reihenfolge.
- **Do** Zustand nur durch Umkehrung zeigen: schwarzer Block, weiße Schrift, Linien und Striche weiß.
- **Do** Linien nur als Etikettstruktur setzen: 2 px Trennung, 1,5 px Fuge, Haarlinie nur im Lieferschein.
- **Do** Strichcodes echt aus der Teil- oder Dropnummer erzeugen (Code 128 B), nie als Bild oder Zufallsmuster.
- **Do** Nummern, Preise und Zeiten mit Tabellenziffern setzen.
- **Do** Ware als Freisteller auf der Ware-Kachel mit weichem Schatten zeigen, Kjells eigene Fotos randlos als Grund.

### Don't:
- **Don't** eine Akzentfarbe einführen: kein Rot, kein Pistaziengrün, kein Pastell, kein Kobalt, keine Signalfarbe für Fehler oder Erfolg.
- **Don't** runden: keine Pillenformen, keine weichen Karten, keine Kreise als Knöpfe.
- **Don't** Creme oder Beige als Fläche verwenden; Etiketten sind reines Weiß.
- **Don't** Bodoni-Kursive oder eine andere Serife setzen, und keine breite Anybody-Wortmarke.
- **Don't** kleine gesperrte Versalzeilen über Titel setzen; Feldnamen stehen in normaler Schreibung.
- **Don't** Linien als Schmuck ziehen (Zierstriche unter Titeln, Rahmen um Abschnitte, Trennornamente).
- **Don't** das Logo auf ein Etikett setzen; das Logo bleibt das Chrom-3D-Zeichen im Kopf, auf Etiketten steht der Absender als einfache Schrift.
- **Don't** fremde Stockfotos oder Schwarzweißfotos von Menschen zeigen; nur Kjells Fotos und die echten Teile.
- **Don't** harte Versatzschatten oder schwebende Karten verwenden.
- **Don't** Mono für Namen, Größen, Preise oder Sätze verwenden.
