---
name: The Vintage Market
description: Geprüfte Designer-Stücke aus zweiter Hand, jeden Freitag ein nummerierter Drop. Startseite in der Fassung „Laden“ (nach noneofus.de und reviereclub.com), seit 19.12.2026 abends.
colors:
  druck: "#0b0b0b"
  papier: "#ffffff"
  kachel: "#f1f1ef"
  leise: "#5c5c5c"
  fuge: "#dcdcd8"
  leise-invers: "#c9c9c9"
  knopf-hover: "#2b2b2b"
  beton: "#6f6a62"
typography:
  titel:
    fontFamily: "Archivo, Helvetica Neue, Helvetica, Arial, sans-serif"
    fontSize: "clamp(4.5rem, 9.6vw, 9.5rem)"
    fontWeight: 900
    lineHeight: 0.84
    letterSpacing: "-0.03em"
    textTransform: uppercase
  headline:
    fontFamily: "Archivo, Helvetica Neue, Helvetica, Arial, sans-serif"
    fontSize: "clamp(2.25rem, 4.4vw, 4rem)"
    fontWeight: 900
    lineHeight: 0.9
    letterSpacing: "-0.02em"
    textTransform: uppercase
  uhr:
    fontFamily: "Archivo, Helvetica Neue, Helvetica, Arial, sans-serif"
    fontSize: "clamp(2.75rem, 5.6vw, 5.5rem)"
    fontWeight: 900
    lineHeight: 0.85
    fontFeature: "tnum"
  marke:
    fontFamily: "Archivo, Helvetica Neue, Helvetica, Arial, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 800
    letterSpacing: "0.04em"
    textTransform: uppercase
  etikett:
    fontFamily: "Archivo, Helvetica Neue, Helvetica, Arial, sans-serif"
    fontSize: "0.6875rem–0.75rem"
    fontWeight: 700
    letterSpacing: "0.06–0.1em"
    textTransform: uppercase
  body:
    fontFamily: "Archivo, Helvetica Neue, Helvetica, Arial, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.5
rounded:
  knopf: "4px"
  chip: "3px"
  abzeichen: "2px"
  uhrkasten: "6px"
  karte: "10px"
spacing:
  rand: "clamp(18px, 4vw, 56px)"
  abschnitt: "clamp(72px, 8vw, 128px)"
  abschnitt-handy: "72px"
---

# The Vintage Market: Startseite „Laden“

Stile: `src/laden.css` (nur Startseite, lädt über `src/edel-start.css` nach `edel.css`). Vorige Fassung „Sendung“ liegt mit ihrer DESIGN.md in `alt/vor-laden-1912/`.

## Herkunft

Kjell am 19.12.2026 zur Fassung „Sendung“ (Thermo-Etiketten): „nein das gefällt mir nicht, eher so wie noneofus und reviere club“.

- **Von noneofus.de:** fette Versal-Überschriften, Countdown in vier Kästen, Karten mit kräftigem Rand, Kategorien als große Fotos mit Schrift darauf, Text über uns in der Mitte.
- **Von reviereclub.com:** schwarzes Ansageband, Zusagen-Leiste unter dem Titelbild, Raster auf hellgrauen Kacheln mit weißen Abzeichen, Marke und Preis klein in einer Zeile, Hover zeigt ein zweites Foto.
- **Nicht übernommen:** Gelb und Rot von noneofus (Rot ist abgelehnt), fremde Menschenfotos von Reviere (abgelehnt), Pillenknöpfe, Popups, Bewertungen (es gibt keine echten).

## Regeln

1. **Nur Schwarz, Weiß, Hellgrau.** Farbe kommt allein aus Kjells Fotos und der Ware.
2. **Überschriften:** Archivo 900, Versalien, Zeilenabstand 0,84–0,9. Keine breite Schrift (Anybody bleibt abgelehnt).
3. **Kleine Etiketten** (Band, Zusagen, Abzeichen, Knöpfe, Chips): Archivo 700–800, Versalien, Sperrung 0,04–0,1 em.
4. **Rundung knapp:** Knöpfe 4 px, Chips 3 px, Abzeichen 2 px, Uhrkästen 6 px, Karten 10 px. Fotos und Kacheln eckig.
5. **Ränder 2 px schwarz** an Karten, Eingabefeld, Mein-Maß-Knopf; Abschnitte trennt eine 2-px-Linie.
6. **Ware weich:** Freisteller mit Schlagschatten auf `#f1f1ef`; beim Überfahren Kjells unbearbeitetes Foto (`fotos[0]`), 12 % gezoomt, weil zwei Originalfotos einen weißen Rahmen tragen.

## Aufbau (oben nach unten)

1. Ansageband schwarz (Handy: nur der erste Satz).
2. Titel: Betonfoto randlos, „DROP 15 / IST DA“ riesig unten links, Unterzeile mit Stand, Knöpfe „Zum Drop“ (weiß) und „Drop-Alarm“ (Rahmen). Der Kopf liegt weiß auf dem Foto.
3. Zusagen-Leiste: vier Punkte mit Strichsymbolen, der letzte mit laufender Uhr (Handy 2 × 2).
4. Kategorien: vier Fotos 3:4, Name fett, darunter „x Teile im Laden“ unterstrichen (Handy 2 × 2).
5. Im Laden: Titel links, Stand rechts, Chips (schwarz = gewählt), Raster 4/3/2 Spalten. Am Ende ein schwarzer Block „Das war alles.“, der die letzte Reihe füllt (Handy: volle Breite).
6. Drop-Alarm: links Karte mit Uhr in vier schwarzen Kästen, rechts Karte mit Anmeldung.
7. Geprüft: Pirelli-Jacke auf Kachel, vier Punkte mit Linien zur Liste, drei Faktenkarten.
8. Im Detail: vier Nahaufnahmen (Handy: Wischreihe).
9. Über uns: kurzer Text in der Mitte.
10. Fragen, dann der Fuß mit der Wortmarke TVM / Vintage Market.

## Bewegung

Titel: Überschrift steigt 28 px auf, Ober-/Unterzeile und Knöpfe blenden gestaffelt ein. Beim Scrollen blenden `.zeig`-Elemente ein. Die Prüflinien zeichnen sich einmal. Reduzierte Bewegung: nichts davon.

## Messwerte (19.12., gebaute Fassung, Handy)

LCP 0,90 s, CLS 0, 426 kB übertragen.
