# The Vintage Market: Anleitung für Agenten und Mitarbeiter

Shop für geprüfte Designer-Stücke aus zweiter Hand (Prada, Stone Island, C.P. Company, Louis Vuitton …). Jeden Freitag um 18 Uhr kommt ein nummerierter Drop, jedes Teil gibt es nur einmal. Projekt von Kjell; das Repo gehört ihm.

## Starten

Voraussetzungen: Node 22 oder neuer, Rust (stabil, Edition 2024), macOS oder Linux.

```bash
npm install
cd server && cargo build --release && cd ..
cp server/.env.beispiel server/.env
npm run dev
```

- Seite: http://localhost:4932. Der Dev-Server startet das Backend selbst mit (Port 4933, `/api` und `/bilder` werden durchgereicht).
- Ohne Werte in `server/.env` läuft alles im Entwurf: Kasse mit Testzahlung, Mails landen nur im Postausgang der Datenbank. Für das Dashboard `/owner/` ein eigenes `OWNER_PASSWORT` eintragen.
- Datenbank und Bilder-Uploads liegen in `server/daten/` (nicht im Repo). Beim ersten Start legt der Server sie an, aber nur mit wenigen Startteilen. Für denselben Bestand wie online (17 echte Teile, Drops 14 bis 16) einmal nach dem ersten Start, bei gestopptem Server:

  ```bash
  sqlite3 server/daten/tvm.db < server/startbestand.sql
  ```

  Die Datei enthält nur Teile und Drops, keine Kunden, Bestellungen oder Einkaufspreise. Kjell erzeugt sie neu mit `python3 tools/startbestand.py`.

## Aufbau

- **Seiten:** `index.html` (Startseite), `teil/`, `kasse/`, `konto/`, `danke/`, `owner/` (Dashboard), `rechtliches/`. Vite baut alle als Mehrseiten-App.
- **Bausteine:** `<!-- baustein:kopf -->` im HTML wird durch `src/bausteine/kopf.html` ersetzt (Plugin in `vite.config.ts`).
- **Skripte:** TypeScript ohne Framework in `src/`. GSAP, Lenis, three.js (das drehende 3D-Logo im Kopf: `src/kopflogo.ts`).
- **Stile, Reihenfolge auf der Startseite:** `style.css`, `seiten.css`, `auslage.css`, `katalog.css`, dann `edel-start.css`. Letzteres holt `edel.css` und `laden.css` (die aktuelle Startseite) als Letztes. `sendung.css` und `strichcode.ts` gehören zu einer abgelehnten Fassung und werden nicht geladen.
- **Backend:** Rust in `server/` (axum, SQLite über rusqlite). Drops, Teile, Tasche, Ränge Bronze/Silber/Gold, Kasse (Stripe), Mails (Resend), Owner-API.
- **Bilder:** fertige Bilder in `public/img/` (Freisteller in `img/k/`, Fotos in `img/klar/`). Die Rohfotos liegen nur bei Kjell; neue Bilder bei ihm anfragen.
- **Werkzeuge:** `tools/` (Node und Python). Viele davon sind Einmal-Skripte; die wichtigen stehen unten.

## Prüfen, bevor etwas fertig ist

```bash
npx tsc --noEmit -p .
npx vite build
node tools/ablauf.mjs              # ganzer Kaufablauf im Browser, endet mit „Keine Fehler.“
node tools/schaufenster.mjs        # statische Fassung für Vercel nach .deploy/
node tools/schaufenster-pruef.mjs  # prüft diese Fassung
```

- `ablauf.mjs` und die Bild-Werkzeuge nutzen Google Chrome unter `/Applications/Google Chrome.app` (macOS). Auf Linux den Pfad in den Skripten anpassen.
- Der Ablauftest braucht laufenden Dev-Server und Backend. Bricht er ab, vorher `node tools/testweg.mjs` laufen lassen (räumt Testkunden weg).
- Vite ordnet im Bau gemeinsame Stylesheets vor seitenspezifische. Deshalb Dev gegen Bau vergleichen: `node tools/stilvergleich.mjs http://localhost:4932/ http://localhost:4931/ 1440` (der Bau läuft mit `node tools/schaufenster-pruef.mjs --dienen` auf 4931).
- Bildschirmfotos der Startseite: `WARTE=1600 node tools/edelblick.mjs / <name>` schreibt nach `loop/edel/<name>/`.
- Ladezeit am Handy: `node tools/handymess.mjs dist` (gzip, wie online). Stand 19.12.2026: LCP 0,9 s, CLS 0, 426 kB.

## Gestaltung

- Aktuelle Regeln der Startseite: `DESIGN.md` (Fassung „Laden“ nach noneofus.de und reviereclub.com). Produkt und Zielgruppe: `PRODUCT.md`. Verlauf aller Fassungen: `design-system.md`.
- Nur Schwarz, Weiß, Hellgrau; Farbe kommt aus den Fotos der Ware. Schrift Archivo (lokal in `public/fonts/`), Titel 900 in Versalien.
- Von Kjell abgelehnt, nicht wieder einführen: Rot als Akzent, Pistazie, Pastell, Pillenknöpfe, Creme, Bodoni-Kursive, breite Anybody-Wortmarke, Etikett-Logo, fremde Stock- oder Menschenfotos, die Thermo-Etiketten-Fassung „Sendung“.
- Bleibt: das drehende 3D-Chromlogo im Kopf und die Wortmarke „TVM / Vintage Market“ im Fuß.
- Nur echte Fotos der echten Teile. Keine erfundenen Ansichten, keine erfundenen Bewertungen oder Kundenzahlen.

## Ältere Fassungen

- `alt/`: Einzeldateien früherer Stände, benannt nach Datum (`index-vor-1512.html` = vor dem 15.12.). Ganze Fassungen der Startseite: `vor-luxus-1812`, `vor-beton-1812`, `vor-wand-1812`, `vor-sendung-1912` (die Fassung vor „Sendung“), `vor-laden-1912` („Sendung“ selbst, abgelehnt). Logos: `logo-1212`, `logo-1312`, `logo3d-v5/v6`.
- `sicherung/2026-12-15-vor-makeover/`: das ganze Projekt vor dem Umbau zur hellen Fassung (Stand „Mix“ mit Rängen), ohne Datenbank.
- Was wann und warum geändert wurde: `design-system.md` (von oben nach unten chronologisch).
- Nur zum Nachschlagen. Nichts davon wird geladen oder gebaut.

## Regeln

- **Keine Geheimnisse ins Repo:** keine Schlüssel, Passwörter, Tokens. Nur `server/.env.beispiel` mit leeren Werten.
- **Online geht nur Kjell:** thevintagemarket.de läuft auf Vercel. Nicht selbst hochladen und keine Domain- oder DNS-Einstellungen ändern.
- Die Seite bleibt `noindex` (siehe `public/vercel.json`), bis Impressum und Rechtstexte stehen.
- Arbeiten auf einem eigenen Branch, dann Pull Request auf `main`. Kjell schaut drüber und führt zusammen.
- Texte auf der Seite sind Deutsch, kurz und sachlich.
