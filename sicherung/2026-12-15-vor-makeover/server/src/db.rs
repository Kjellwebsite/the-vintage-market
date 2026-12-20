//! Datenbank: Schema, Startdaten, kleine Helfer.
use rusqlite::{Connection, params};
use std::time::Duration;

const SCHEMA: &str = r#"
CREATE TABLE IF NOT EXISTS regeln (schluessel TEXT PRIMARY KEY, wert INTEGER NOT NULL);

CREATE TABLE IF NOT EXISTS drops (
  id INTEGER PRIMARY KEY,
  nr INTEGER NOT NULL UNIQUE,
  titel TEXT NOT NULL DEFAULT '',
  start INTEGER NOT NULL,
  notiz TEXT NOT NULL DEFAULT '',
  alarm_gesendet INTEGER,
  demo INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS teile (
  id INTEGER PRIMARY KEY,
  kennung TEXT NOT NULL UNIQUE,
  drop_id INTEGER NOT NULL REFERENCES drops(id),
  marke TEXT NOT NULL,
  name TEXT NOT NULL,
  preis INTEGER NOT NULL,
  alt_preis INTEGER,
  groesse TEXT NOT NULL,
  kat TEXT NOT NULL,
  zustand INTEGER NOT NULL,
  marker TEXT,
  bild TEXT NOT NULL DEFAULT '',
  bild_klein TEXT NOT NULL DEFAULT '',
  bild_b INTEGER NOT NULL DEFAULT 0,
  bild_h INTEGER NOT NULL DEFAULT 0,
  bildtext TEXT NOT NULL DEFAULT '',
  beschreibung TEXT NOT NULL DEFAULT '',
  mass_wort TEXT NOT NULL DEFAULT 'Brust',
  mass_cm INTEGER NOT NULL DEFAULT 0,
  mass_y REAL, mass_x0 REAL, mass_x1 REAL, mass_w REAL,
  laenge INTEGER,
  status TEXT NOT NULL DEFAULT 'frei',
  sperre_sitzung TEXT, sperre_bis INTEGER,
  halt_kunde INTEGER, halt_bis INTEGER,
  bestellung_id INTEGER,
  reihenfolge INTEGER NOT NULL DEFAULT 0,
  aufrufe INTEGER NOT NULL DEFAULT 0,
  angelegt INTEGER NOT NULL,
  demo INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS kunden (
  id INTEGER PRIMARY KEY,
  mail TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL DEFAULT '',
  gutschrift INTEGER NOT NULL DEFAULT 0,
  angelegt INTEGER NOT NULL,
  demo INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS sitzungen (
  id TEXT PRIMARY KEY,
  kunde_id INTEGER,
  owner INTEGER NOT NULL DEFAULT 0,
  entwurf_kaeufe INTEGER,
  angelegt INTEGER NOT NULL,
  gesehen INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS tasche (
  sitzung TEXT NOT NULL,
  teil_id INTEGER NOT NULL,
  angelegt INTEGER NOT NULL,
  PRIMARY KEY (sitzung, teil_id)
);

CREATE TABLE IF NOT EXISTS gesehen (sitzung TEXT NOT NULL, teil_id INTEGER NOT NULL, PRIMARY KEY (sitzung, teil_id));

CREATE TABLE IF NOT EXISTS codes (
  mail TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  bis INTEGER NOT NULL,
  versuche INTEGER NOT NULL DEFAULT 0,
  angelegt INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS reservierungen (
  id INTEGER PRIMARY KEY,
  kunde_id INTEGER NOT NULL,
  drop_id INTEGER NOT NULL,
  teil_id INTEGER,
  angelegt INTEGER NOT NULL,
  bis INTEGER NOT NULL,
  UNIQUE (kunde_id, drop_id)
);

CREATE TABLE IF NOT EXISTS bestellungen (
  id INTEGER PRIMARY KEY,
  nr TEXT NOT NULL UNIQUE,
  schluessel TEXT NOT NULL,
  kunde_id INTEGER NOT NULL,
  sitzung TEXT,
  status TEXT NOT NULL,
  mail TEXT NOT NULL, name TEXT NOT NULL, strasse TEXT NOT NULL, plz TEXT NOT NULL, ort TEXT NOT NULL, land TEXT NOT NULL,
  zwischensumme INTEGER NOT NULL, rabatt INTEGER NOT NULL, versand INTEGER NOT NULL, summe INTEGER NOT NULL,
  stufe INTEGER NOT NULL,
  zahlung TEXT NOT NULL,
  zahlung_ref TEXT,
  sendung TEXT NOT NULL DEFAULT '',
  angelegt INTEGER NOT NULL, bezahlt INTEGER, versendet INTEGER, frist INTEGER NOT NULL,
  test INTEGER NOT NULL DEFAULT 0,
  demo INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS posten (
  bestellung_id INTEGER NOT NULL,
  teil_id INTEGER NOT NULL,
  marke TEXT NOT NULL, name TEXT NOT NULL,
  preis INTEGER NOT NULL, bezahlt_preis INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS alarm (
  mail TEXT PRIMARY KEY,
  schluessel TEXT NOT NULL,
  bestaetigt INTEGER NOT NULL DEFAULT 0,
  angelegt INTEGER NOT NULL,
  demo INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS post (
  id INTEGER PRIMARY KEY,
  an TEXT NOT NULL, betreff TEXT NOT NULL, text TEXT NOT NULL, art TEXT NOT NULL,
  angelegt INTEGER NOT NULL, gesendet INTEGER, versuche INTEGER NOT NULL DEFAULT 0, fehler TEXT
);

CREATE TABLE IF NOT EXISTS besuche (tag TEXT PRIMARY KEY, zahl INTEGER NOT NULL DEFAULT 0, demo INTEGER NOT NULL DEFAULT 0);

CREATE INDEX IF NOT EXISTS teile_drop ON teile(drop_id);
CREATE INDEX IF NOT EXISTS bestellungen_kunde ON bestellungen(kunde_id);
CREATE INDEX IF NOT EXISTS posten_bestellung ON posten(bestellung_id);
"#;

/// Regeln des Ladens mit Kjells Vorgaben als Startwert (02.12.2026):
/// Silber ab 2 Käufen = 10 % auf alles, Gold ab 5 Käufen = dazu 24 h früher und 1 Reservierung pro Drop.
pub const REGELN: &[(&str, i64)] = &[
    ("silber_ab", 2),
    ("gold_ab", 5),
    ("rabatt_prozent", 10),
    ("frueher_stunden", 24),
    ("reserv_stunden", 24),
    ("tasche_minuten", 15),
    ("kasse_minuten", 30),
    ("frei_ab", 15000),
    ("versand", 490),
    ("versand_eu", 1290),
];

pub fn oeffne(pfad: &str) -> rusqlite::Result<Connection> {
    let c = Connection::open(pfad)?;
    c.pragma_update(None, "journal_mode", "WAL")?;
    c.busy_timeout(Duration::from_secs(5))?;
    richte_ein(&c)?;
    Ok(c)
}

/// Spalten und Tabellen, die nach dem ersten Stand dazugekommen sind. Läuft bei jedem Start und ändert nur, was fehlt.
fn erweitere(c: &Connection) -> rusqlite::Result<()> {
    let neu: &[(&str, &str, &str)] = &[
        ("teile", "fotos", "TEXT NOT NULL DEFAULT '[]'"),
        ("teile", "masse", "TEXT NOT NULL DEFAULT '[]'"),
        ("teile", "einkauf", "INTEGER"),
        ("teile", "laenge_linie", "TEXT NOT NULL DEFAULT ''"),
        ("bestellungen", "zugestellt", "INTEGER"),
        ("bestellungen", "rueckgabe", "INTEGER"),
        ("bestellungen", "rueckgabe_grund", "TEXT NOT NULL DEFAULT ''"),
        ("bestellungen", "erstattet", "INTEGER"),
    ];
    for (tabelle, spalte, art) in neu {
        let da: i64 = c.query_row(&format!("SELECT COUNT(*) FROM pragma_table_info('{tabelle}') WHERE name = ?1"), params![spalte], |z| z.get(0))?;
        if da == 0 {
            c.execute_batch(&format!("ALTER TABLE {tabelle} ADD COLUMN {spalte} {art}"))?;
        }
    }
    // Bestellnummern kommen aus einem Zähler, damit nie eine Nummer zweimal vergeben wird (auch nicht nach dem Löschen von Testbestellungen)
    c.execute_batch("CREATE TABLE IF NOT EXISTS zaehler (name TEXT PRIMARY KEY, wert INTEGER NOT NULL)")?;
    c.execute("INSERT OR IGNORE INTO zaehler (name, wert) SELECT 'bestellung', COALESCE(MAX(id) + 100, 0) FROM bestellungen", [])?;
    // Kjells sechs Teile: das unbearbeitete Foto als zweite Ansicht und weitere Maße (Platzhalter wie die übrigen Maße)
    // Messlinie der Länge (Kragenansatz bis Saum) in Prozent der Bildhöhe, für Kjells Jacken
    for (kennung, linie) in [("pirelli", r#"{"y0":19,"y1":90}"#), ("softshell", r#"{"y0":30,"y1":88}"#), ("kapuze", r#"{"y0":24,"y1":84}"#), ("stone-grau", r#"{"y0":16,"y1":93}"#)] {
        c.execute("UPDATE teile SET laenge_linie = ?1 WHERE kennung = ?2 AND laenge_linie = '' AND bild LIKE '/img/k/%'", params![linie, kennung])?;
    }
    // Die Kapuzenjacke liegt schräg: Die Längenlinie reicht links vom Kragenansatz bis zur Saumecke (sie endete zu früh)
    c.execute(r#"UPDATE teile SET laenge_linie = '{"y0":26,"y1":90}' WHERE kennung = 'kapuze' AND laenge_linie = '{"y0":24,"y1":84}'"#, [])?;
    // Die Kapuzenjacke ist im Bild aufgerichtet (vorher 16° gedreht): Brust auf Achselhöhe, Länge vom Kragenansatz bis
    // zum Saum, beide Linien im selben Maßstab (8,7 und 8,8 px je cm)
    c.execute("UPDATE teile SET bild_b = 712, bild_h = 964, mass_y = 35.0, mass_x0 = 12.0, mass_x1 = 83.0, mass_w = 0.0 WHERE kennung = 'kapuze' AND mass_w = -12.0", [])?;
    c.execute(r#"UPDATE teile SET laenge_linie = '{"y0":28,"y1":90}' WHERE kennung = 'kapuze' AND laenge_linie IN ('{"y0":24,"y1":84}', '{"y0":26,"y1":90}')"#, [])?;
    // Achsel zu Achsel liegt bei der aufgerichteten Kapuzenjacke bei 50 % der Höhe (35 % war unter dem Kragen)
    c.execute("UPDATE teile SET mass_y = 50.0, mass_x0 = 13.0, mass_x1 = 84.0 WHERE kennung = 'kapuze' AND mass_y = 35.0", [])?;
    // Länge im Maßstab der Brust: 71 % Breite für 58 cm, also 68 cm = 61,5 % Höhe (vorher 62 %, 1 % zu lang)
    c.execute(r#"UPDATE teile SET laenge_linie = '{"y0":28,"y1":89.5}' WHERE kennung = 'kapuze' AND laenge_linie = '{"y0":28,"y1":90}'"#, [])?;
    // „Pirelli-Jacke“ mit Bindestrich
    c.execute("UPDATE teile SET name = 'Luna Rossa Pirelli-Jacke' WHERE kennung = 'pirelli' AND name = 'Luna Rossa Pirelli Jacke'", [])?;
    // nachgemessen an den Seitennähten: 52 %
    c.execute("UPDATE teile SET mass_y = 52.0 WHERE kennung = 'kapuze' AND mass_y = 50.0", [])?;
    // Die Brustlinie der Pirelli-Jacke gehört auf Achselhöhe (sie stand auf Höhe der Taschen)
    c.execute("UPDATE teile SET mass_y = 43.0, mass_x0 = 19.0, mass_x1 = 85.0 WHERE kennung = 'pirelli' AND mass_y = 52.0", [])?;
    for (kennung, fotos, masse) in STARTFOTOS {
        c.execute("UPDATE teile SET fotos = ?1 WHERE kennung = ?2 AND fotos = '[]' AND bild LIKE '/img/k/%'", params![fotos, kennung])?;
        c.execute("UPDATE teile SET masse = ?1 WHERE kennung = ?2 AND masse = '[]' AND bild LIKE '/img/k/%'", params![masse, kennung])?;
    }
    hochskaliert(c)?;
    ware_1212(c)?;
    Ok(())
}

/// 12.12.2026: Kjells zweite Fotoreihe, neun Teile für den laufenden Drop (Bilder aus tools/frei2.py, frei2-nach.py, ware2.mjs).
/// Preise und Maße sind Platzhalter wie bei den ersten Teilen; Messlinien am Bild fehlen, bis gemessen ist.
/// Läuft einmal: Sobald ein Teil der Reihe da ist, bleibt alles, wie es ist (der Owner kann es danach ändern).
fn ware_1212(c: &Connection) -> rusqlite::Result<()> {
    struct Neu {
        kennung: &'static str,
        marke: &'static str,
        name: &'static str,
        preis: i64,
        groesse: &'static str,
        kat: &'static str,
        zustand: i64,
        marker: Option<&'static str>,
        b: i64,
        h: i64,
        bildtext: &'static str,
        mass: (&'static str, i64),
        laenge: i64,
        fotos: &'static str,
        masse: &'static str,
    }
    // in den Drop, der gerade läuft (die Reihe kam am 12.12., da lief schon Drop 15)
    let laufend: Option<i64> = c
        .query_row("SELECT id FROM drops WHERE demo = 0 AND start <= CAST(strftime('%s', 'now') AS INTEGER) ORDER BY start DESC LIMIT 1", [], |z| z.get(0))
        .ok();
    let Some(laufend) = laufend else { return Ok(()) };
    let da: i64 = c.query_row("SELECT COUNT(*) FROM teile WHERE kennung = 'stone-parka'", [], |z| z.get(0))?;
    if da > 0 {
        return Ok(());
    }
    let neu: &[Neu] = &[
        Neu { kennung: "stone-parka", marke: "Stone Island", name: "Daunenparka Weiß", preis: 58900, groesse: "L", kat: "Jacken", zustand: 9, marker: Some("Selten"), b: 1046, h: 1174, bildtext: "Weißer Stone-Island-Daunenparka mit Kapuze und schwarzen Knöpfen, Kompass-Badge am Ärmel", mass: ("Brust", 62), laenge: 82, fotos: "[{\"bild\": \"/img/k/stone-parka-roh.webp\", \"b\": 1500, \"h\": 2000, \"text\": \"Unbearbeitetes Foto: der Parka auf Beton\"}, {\"bild\": \"/img/k/stone-parka-d1.webp\", \"b\": 640, \"h\": 640, \"text\": \"Kompass-Badge am Ärmel\"}, {\"bild\": \"/img/k/stone-parka-d2.webp\", \"b\": 640, \"h\": 640, \"text\": \"Kapuze und Knopfleiste\"}]", masse: "[{\"wort\": \"Ärmel\", \"cm\": 66}, {\"wort\": \"Schulter\", \"cm\": 50}]" },
        Neu { kennung: "prada-pelz", marke: "Prada", name: "Daunenjacke Taupe mit Pelzkapuze", preis: 54900, groesse: "S", kat: "Jacken", zustand: 8, marker: Some("Selten"), b: 828, h: 1060, bildtext: "Glänzende Prada-Daunenjacke in Taupe mit Pelzbesatz an der Kapuze", mass: ("Brust", 52), laenge: 66, fotos: "[{\"bild\": \"/img/k/prada-pelz-roh.webp\", \"b\": 1125, \"h\": 1312, \"text\": \"Unbearbeitetes Foto: die Jacke vor hellem Grund\"}, {\"bild\": \"/img/k/prada-pelz-d1.webp\", \"b\": 640, \"h\": 640, \"text\": \"Prada-Dreieck am Ärmel\"}, {\"bild\": \"/img/k/prada-pelz-d2.webp\", \"b\": 640, \"h\": 640, \"text\": \"Kapuze mit Pelzbesatz\"}]", masse: "[{\"wort\": \"Ärmel\", \"cm\": 62}, {\"wort\": \"Schulter\", \"cm\": 44}]" },
        Neu { kennung: "cp-strick", marke: "C.P. Company", name: "Lens Strickhoodie Taupe", preis: 19900, groesse: "L", kat: "Pullover", zustand: 8, marker: None, b: 1358, h: 1615, bildtext: "Taupefarbener Strick-Hoodie von C.P. Company mit Linse am Ärmel", mass: ("Brust", 60), laenge: 69, fotos: "[{\"bild\": \"/img/k/cp-strick-roh.webp\", \"b\": 1500, \"h\": 2000, \"text\": \"Unbearbeitetes Foto: der Hoodie auf hellem Fell\"}, {\"bild\": \"/img/k/cp-strick-d1.webp\", \"b\": 640, \"h\": 640, \"text\": \"Linse am Ärmel\"}, {\"bild\": \"/img/k/cp-strick-d2.webp\", \"b\": 640, \"h\": 640, \"text\": \"Kapuze mit Kordel\"}]", masse: "[{\"wort\": \"Ärmel\", \"cm\": 64}, {\"wort\": \"Schulter\", \"cm\": 52}]" },
        Neu { kennung: "prada-weiss", marke: "Prada", name: "Daunenjacke Weiß mit Kapuze", preis: 48900, groesse: "M", kat: "Jacken", zustand: 8, marker: None, b: 851, h: 1010, bildtext: "Weiße Prada-Daunenjacke mit Kapuze, Dreieck-Logo am Ärmel", mass: ("Brust", 56), laenge: 70, fotos: "[{\"bild\": \"/img/k/prada-weiss-roh.webp\", \"b\": 997, \"h\": 1207, \"text\": \"Unbearbeitetes Foto: die Jacke vor hellem Grund\"}, {\"bild\": \"/img/k/prada-weiss-d1.webp\", \"b\": 640, \"h\": 640, \"text\": \"Prada-Dreieck am Ärmel\"}, {\"bild\": \"/img/k/prada-weiss-d2.webp\", \"b\": 640, \"h\": 640, \"text\": \"Kapuze und Reißverschluss\"}]", masse: "[{\"wort\": \"Ärmel\", \"cm\": 64}, {\"wort\": \"Schulter\", \"cm\": 46}]" },
        Neu { kennung: "cp-hoodie", marke: "C.P. Company", name: "Hoodie Oliv mit Nylon-Tasche", preis: 17900, groesse: "L", kat: "Pullover", zustand: 10, marker: Some("Mit Etikett"), b: 1072, h: 1094, bildtext: "Olivbrauner C.P.-Company-Hoodie mit aufgesetzter Nylon-Tasche, Etikett noch dran", mass: ("Brust", 62), laenge: 70, fotos: "[{\"bild\": \"/img/k/cp-hoodie-roh.webp\", \"b\": 1500, \"h\": 2000, \"text\": \"Unbearbeitetes Foto: der Hoodie auf Beton\"}, {\"bild\": \"/img/k/cp-hoodie-d1.webp\", \"b\": 640, \"h\": 640, \"text\": \"C.P.-Company-Schriftzug\"}, {\"bild\": \"/img/k/cp-hoodie-d2.webp\", \"b\": 640, \"h\": 640, \"text\": \"Etikett hängt noch dran\"}]", masse: "[{\"wort\": \"Ärmel\", \"cm\": 63}, {\"wort\": \"Schulter\", \"cm\": 56}]" },
        Neu { kennung: "ysl-strick", marke: "Yves Saint Laurent", name: "Strickpullover Mint mit Logo", preis: 22900, groesse: "L", kat: "Pullover", zustand: 8, marker: Some("Selten"), b: 849, h: 761, bildtext: "Mintfarbener Strickpullover mit eingestricktem YSL-Logo und braunen Streifen", mass: ("Brust", 58), laenge: 68, fotos: "[{\"bild\": \"/img/k/ysl-strick-roh.webp\", \"b\": 1125, \"h\": 1322, \"text\": \"Unbearbeitetes Foto: der Pullover liegend\"}, {\"bild\": \"/img/k/ysl-strick-d1.webp\", \"b\": 640, \"h\": 640, \"text\": \"Eingestricktes YSL-Logo\"}, {\"bild\": \"/img/k/ysl-strick-d2.webp\", \"b\": 640, \"h\": 640, \"text\": \"Kragen mit Etikett\"}]", masse: "[{\"wort\": \"Ärmel\", \"cm\": 62}, {\"wort\": \"Schulter\", \"cm\": 48}]" },
        Neu { kennung: "prada-fleece", marke: "Prada", name: "Linea Rossa Fleecejacke Schwarz", preis: 24900, groesse: "M", kat: "Jacken", zustand: 8, marker: Some("Selten"), b: 1947, h: 1830, bildtext: "Schwarze Prada-Fleecejacke mit Stehkragen und rotem Linea-Rossa-Etikett", mass: ("Brust", 56), laenge: 64, fotos: "[{\"bild\": \"/img/k/prada-fleece-roh.webp\", \"b\": 2000, \"h\": 1979, \"text\": \"Unbearbeitetes Foto: die Jacke auf dem Bett\"}, {\"bild\": \"/img/k/prada-fleece-d1.webp\", \"b\": 640, \"h\": 640, \"text\": \"Rotes Linea-Rossa-Etikett\"}, {\"bild\": \"/img/k/prada-fleece-d2.webp\", \"b\": 640, \"h\": 640, \"text\": \"Kragen und Reißverschluss\"}]", masse: "[{\"wort\": \"Ärmel\", \"cm\": 63}, {\"wort\": \"Schulter\", \"cm\": 45}]" },
        Neu { kennung: "cp-zip", marke: "C.P. Company", name: "Lens Zip-Sweatjacke Grau", preis: 16900, groesse: "XL", kat: "Pullover", zustand: 8, marker: None, b: 1382, h: 1158, bildtext: "Graue Sweatjacke von C.P. Company mit Stehkragen und Linse am Ärmel", mass: ("Brust", 64), laenge: 72, fotos: "[{\"bild\": \"/img/k/cp-zip-roh.webp\", \"b\": 1500, \"h\": 2000, \"text\": \"Unbearbeitetes Foto: die Jacke auf Beton\"}, {\"bild\": \"/img/k/cp-zip-d1.webp\", \"b\": 640, \"h\": 640, \"text\": \"Linse am Ärmel\"}, {\"bild\": \"/img/k/cp-zip-d2.webp\", \"b\": 640, \"h\": 640, \"text\": \"Kragen mit Etikett\"}]", masse: "[{\"wort\": \"Ärmel\", \"cm\": 66}, {\"wort\": \"Schulter\", \"cm\": 54}]" },
        Neu { kennung: "stone-polo", marke: "Stone Island", name: "Polo Moosgrün", preis: 11900, groesse: "M", kat: "Shirts", zustand: 10, marker: Some("Mit Etikett"), b: 1329, h: 1249, bildtext: "Moosgrünes Stone-Island-Polo mit Badge auf der Brust, Etikett noch dran", mass: ("Brust", 52), laenge: 70, fotos: "[{\"bild\": \"/img/k/stone-polo-roh.webp\", \"b\": 1500, \"h\": 2000, \"text\": \"Unbearbeitetes Foto: das Polo auf Beton\"}, {\"bild\": \"/img/k/stone-polo-d1.webp\", \"b\": 640, \"h\": 640, \"text\": \"Badge auf der Brust\"}, {\"bild\": \"/img/k/stone-polo-d2.webp\", \"b\": 640, \"h\": 640, \"text\": \"Kragen mit Etikett\"}]", masse: "[{\"wort\": \"Schulter\", \"cm\": 45}]" },
    ];
    for t in neu {
        c.execute(
            "INSERT INTO teile (kennung, drop_id, marke, name, preis, groesse, kat, zustand, marker, bild, bild_klein, bild_b, bild_h, bildtext, mass_wort, mass_cm, laenge, status, reihenfolge, angelegt, fotos, masse)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, 'frei', 99, CAST(strftime('%s', 'now') AS INTEGER), ?18, ?19)",
            params![
                t.kennung, laufend, t.marke, t.name, t.preis, t.groesse, t.kat, t.zustand, t.marker,
                format!("/img/k/{}.webp", t.kennung), format!("/img/k/{}-s.webp", t.kennung), t.b, t.h, t.bildtext,
                t.mass.0, t.mass.1, t.laenge, t.fotos, t.masse
            ],
        )?;
    }
    // alt und neu im Wechsel, damit die neue Reihe nicht hinten klebt
    for (i, k) in ["stone-parka", "pirelli", "prada-pelz", "softshell", "keepall", "cp-strick", "prada-weiss", "goggle", "neverfull", "cp-hoodie", "kapuze", "ysl-strick", "stone-grau", "prada-fleece", "cp-zip", "stone-polo"].iter().enumerate() {
        c.execute("UPDATE teile SET reihenfolge = ?1 WHERE kennung = ?2", params![i as i64, k])?;
    }
    Ok(())
}

/// 10.12.2026: Die Warenbilder unter /img/k/ sind hochskaliert (Real-ESRGAN, tools/hoch.mjs), Hauptbilder genau doppelt.
/// Die Maße in der Datenbank folgen; Werte, die schon neu sind, bleiben stehen.
fn hochskaliert(c: &Connection) -> rusqlite::Result<()> {
    c.execute("UPDATE teile SET bild_b = bild_b * 2, bild_h = bild_h * 2 WHERE bild LIKE '/img/k/%' AND bild_b BETWEEN 1 AND 1000 AND bild_h BETWEEN 1 AND 1000", [])?;
    // weitere Fotos: alte Pixelmaße → neue (Seitenverhältnis gleich, lange Kante höchstens 2000)
    const NEU: &[((i64, i64), (i64, i64))] = &[((640, 640), (1280, 1280)), ((736, 981), (1472, 1962)), ((736, 1052), (1399, 2000)), ((736, 1308), (1125, 2000)), ((400, 900), (800, 1800)), ((736, 920), (1472, 1840))];
    let zeilen: Vec<(i64, String)> = {
        let mut q = c.prepare("SELECT id, fotos FROM teile WHERE fotos LIKE '%/img/k/%'")?;
        q.query_map([], |z| Ok((z.get(0)?, z.get(1)?)))?.collect::<Result<_, _>>()?
    };
    for (id, fotos) in zeilen {
        let Ok(mut liste) = serde_json::from_str::<Vec<serde_json::Value>>(&fotos) else { continue };
        let mut geaendert = false;
        for f in liste.iter_mut() {
            if !f["bild"].as_str().is_some_and(|b| b.starts_with("/img/k/")) {
                continue;
            }
            let alt = (f["b"].as_i64().unwrap_or(0), f["h"].as_i64().unwrap_or(0));
            if let Some((_, (b, h))) = NEU.iter().find(|(a, _)| *a == alt) {
                f["b"] = (*b).into();
                f["h"] = (*h).into();
                geaendert = true;
            }
        }
        if geaendert {
            c.execute("UPDATE teile SET fotos = ?1 WHERE id = ?2", params![serde_json::Value::from(liste).to_string(), id])?;
        }
    }
    Ok(())
}

/// Nächste Bestellnummer aus dem Zähler.
pub fn naechste_nummer(c: &Connection) -> rusqlite::Result<i64> {
    c.execute("UPDATE zaehler SET wert = wert + 1 WHERE name = 'bestellung'", [])?;
    c.query_row("SELECT wert FROM zaehler WHERE name = 'bestellung'", [], |z| z.get(0))
}

const STARTFOTOS: &[(&str, &str, &str)] = &[
    ("pirelli", r#"[{"bild":"/img/k/pirelli-roh.webp","b":736,"h":981,"text":"Unbearbeitetes Foto: die Jacke am Bügel"},{"bild":"/img/k/pirelli-d1.webp","b":640,"h":640,"text":"Pirelli-, Prada- und Luna-Rossa-Druck auf der Brust"},{"bild":"/img/k/pirelli-d2.webp","b":640,"h":640,"text":"Bund mit Streifen und Reißverschluss"}]"#, r#"[{"wort":"Ärmel","cm":64},{"wort":"Schulter","cm":47}]"#),
    ("softshell", r#"[{"bild":"/img/k/softshell-d1.webp","b":640,"h":640,"text":"Goggle-Kapuze mit beiden Linsen"},{"bild":"/img/k/softshell-d2.webp","b":640,"h":640,"text":"Reißverschluss und Brusttasche"}]"#, r#"[{"wort":"Ärmel","cm":65},{"wort":"Schulter","cm":48}]"#),
    ("keepall", r#"[{"bild":"/img/k/keepall-roh.webp","b":736,"h":1052,"text":"Unbearbeitetes Foto: die Tasche auf der Bank"},{"bild":"/img/k/keepall-d1.webp","b":640,"h":640,"text":"Ledergriffe und Naht"},{"bild":"/img/k/keepall-d2.webp","b":640,"h":640,"text":"Monogram-Canvas und Riemen"}]"#, r#"[{"wort":"Höhe","cm":29},{"wort":"Tiefe","cm":22}]"#),
    ("kapuze", r#"[{"bild":"/img/k/kapuze-roh.webp","b":736,"h":981,"text":"Unbearbeitetes Foto: die Jacke liegend"},{"bild":"/img/k/kapuze-d1.webp","b":640,"h":640,"text":"Pirelli- und Luna-Rossa-Druck auf der Brust"},{"bild":"/img/k/kapuze-d2.webp","b":640,"h":640,"text":"Kapuze von innen"}]"#, r#"[{"wort":"Ärmel","cm":66},{"wort":"Schulter","cm":49}]"#),
    ("goggle", r#"[{"bild":"/img/k/goggle-roh.webp","b":736,"h":981,"text":"Unbearbeitetes Foto: Weste und Jacke zusammen"},{"bild":"/img/k/goggle-d1.webp","b":640,"h":640,"text":"Goggle-Kapuze der Weste"},{"bild":"/img/k/goggle-d2.webp","b":640,"h":640,"text":"Goggle-Kapuze der Jacke mit Etikett"}]"#, r#"[{"wort":"Weste, Länge","cm":63},{"wort":"Jacke, Brust","cm":54}]"#),
    ("stone-grau", r#"[{"bild":"/img/k/stone-grau-roh.webp","b":400,"h":900,"text":"Unbearbeitetes Foto: die Jacke am Bügel"},{"bild":"/img/k/stone-grau-d1.webp","b":640,"h":640,"text":"Kompass-Badge am Ärmel"},{"bild":"/img/k/stone-grau-d2.webp","b":640,"h":640,"text":"Kragen und Reißverschluss"}]"#, r#"[{"wort":"Ärmel","cm":67},{"wort":"Schulter","cm":50}]"#),
];

pub fn richte_ein(c: &Connection) -> rusqlite::Result<()> {
    c.execute_batch(SCHEMA)?;
    erweitere(c)?;
    for (k, v) in REGELN {
        c.execute("INSERT OR IGNORE INTO regeln (schluessel, wert) VALUES (?1, ?2)", params![k, v])?;
    }
    Ok(())
}

/// Freitag 18 Uhr Ortszeit, der als nächster kommt (Sekunden seit 1970).
fn naechster_freitag(c: &Connection) -> rusqlite::Result<i64> {
    let kandidat: i64 = c.query_row(
        "SELECT CAST(strftime('%s', datetime('now', 'localtime', 'start of day', 'weekday 5', '+18 hours'), 'utc') AS INTEGER)",
        [],
        |z| z.get(0),
    )?;
    let jetzt: i64 = c.query_row("SELECT CAST(strftime('%s', 'now') AS INTEGER)", [], |z| z.get(0))?;
    Ok(if kandidat <= jetzt { kandidat + 7 * 86400 } else { kandidat })
}

struct Start {
    kennung: &'static str,
    marke: &'static str,
    name: &'static str,
    preis: i64,
    alt: Option<i64>,
    groesse: &'static str,
    kat: &'static str,
    zustand: i64,
    marker: Option<&'static str>,
    b: i64,
    h: i64,
    bildtext: &'static str,
    mass: (&'static str, i64, f64, f64, f64, f64),
    laenge: Option<i64>,
}

/// Kjells sechs Teile aus Drop 14. Preise und Maße sind Platzhalter, bis er die echten liefert.
const TEILE: &[Start] = &[
    Start { kennung: "pirelli", marke: "Prada", name: "Luna Rossa Pirelli-Jacke", preis: 34900, alt: None, groesse: "M", kat: "Jacken", zustand: 9, marker: Some("Selten"), b: 704, h: 1000, bildtext: "Graue Prada-Jacke mit Luna-Rossa- und Pirelli-Logo", mass: ("Brust", 56, 52.0, 14.0, 86.0, 0.0), laenge: Some(66) },
    Start { kennung: "softshell", marke: "C.P. Company", name: "Goggle Softshell Navy", preis: 18900, alt: None, groesse: "M", kat: "Jacken", zustand: 9, marker: Some("Neu"), b: 783, h: 1000, bildtext: "Dunkelblaue Softshell-Jacke mit Goggle-Kapuze", mass: ("Brust", 57, 50.0, 22.0, 72.0, 12.0), laenge: Some(67) },
    Start { kennung: "keepall", marke: "Louis Vuitton", name: "Keepall 50 Monogram", preis: 74900, alt: None, groesse: "ONE", kat: "Taschen", zustand: 8, marker: Some("Selten"), b: 974, h: 841, bildtext: "Braune Reisetasche mit Monogram-Muster und hellen Ledergriffen", mass: ("Länge", 50, 30.0, 8.0, 92.0, 24.0), laenge: None },
    Start { kennung: "kapuze", marke: "Prada", name: "Luna Rossa Kapuzenjacke", preis: 28900, alt: None, groesse: "L", kat: "Jacken", zustand: 9, marker: None, b: 712, h: 964, bildtext: "Hellgraue Prada-Kapuzenjacke mit Luna-Rossa-Logo", mass: ("Brust", 58, 52.0, 13.0, 84.0, 0.0), laenge: Some(68) },
    Start { kennung: "goggle", marke: "C.P. Company", name: "Goggle Daunen-Set, Weste und Jacke", preis: 32900, alt: Some(39000), groesse: "S", kat: "Westen", zustand: 8, marker: Some("Bundle"), b: 795, h: 1000, bildtext: "Bordeauxrote Daunenweste vor einer dunkelblauen Daunenjacke, beide mit Goggle-Kapuze", mass: ("Weste, Brust", 52, 62.0, 6.0, 53.0, 0.0), laenge: None },
    Start { kennung: "stone-grau", marke: "Stone Island", name: "Membrana Kapuzenjacke Grau", preis: 25900, alt: None, groesse: "L", kat: "Jacken", zustand: 9, marker: None, b: 535, h: 1000, bildtext: "Graue Stone-Island-Jacke am Bügel, Kompass-Badge am Ärmel", mass: ("Brust", 60, 45.0, 8.0, 70.0, 0.0), laenge: Some(70) },
];

/// Legt beim ersten Start Drop 14 (läuft) und Drop 15 (kommt) an.
pub fn saeen(c: &Connection, jetzt: i64) -> rusqlite::Result<()> {
    let n: i64 = c.query_row("SELECT COUNT(*) FROM drops", [], |z| z.get(0))?;
    if n > 0 {
        return Ok(());
    }
    let kommt = naechster_freitag(c)?;
    c.execute("INSERT INTO drops (nr, titel, start) VALUES (14, '', ?1)", params![kommt - 7 * 86400])?;
    let drop14 = c.last_insert_rowid();
    c.execute("INSERT INTO drops (nr, titel, start, notiz) VALUES (15, '', ?1, 'Stone Island in Schwarz')", params![kommt])?;
    for (i, t) in TEILE.iter().enumerate() {
        c.execute(
            "INSERT INTO teile (kennung, drop_id, marke, name, preis, alt_preis, groesse, kat, zustand, marker, bild, bild_klein, bild_b, bild_h, bildtext, mass_wort, mass_cm, mass_y, mass_x0, mass_x1, mass_w, laenge, status, reihenfolge, angelegt)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22, 'frei', ?23, ?24)",
            params![
                t.kennung, drop14, t.marke, t.name, t.preis, t.alt, t.groesse, t.kat, t.zustand, t.marker,
                format!("/img/k/{}.webp", t.kennung), format!("/img/k/{}-s.webp", t.kennung), t.b, t.h, t.bildtext,
                t.mass.0, t.mass.1, t.mass.2, t.mass.3, t.mass.4, t.mass.5, t.laenge, i as i64, jetzt
            ],
        )?;
    }
    erweitere(c)?;
    Ok(())
}

#[cfg(test)]
pub fn im_speicher() -> Connection {
    let c = Connection::open_in_memory().unwrap();
    richte_ein(&c).unwrap();
    c
}
