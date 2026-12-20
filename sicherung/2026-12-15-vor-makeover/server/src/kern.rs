//! Die Regeln des Ladens: Rang, Sichtbarkeit der Drops, Tasche mit Sperre, Reservierung, Bestellung, Zahlung.
//! Alles hier arbeitet auf einer Verbindung und bekommt die Uhrzeit von außen, damit es sich prüfen lässt.
use crate::post;
use rusqlite::{Connection, OptionalExtension, params};
use serde_json::{Value, json};
use std::collections::HashMap;
use std::io::Read;

pub struct Fehler {
    pub status: u16,
    pub text: String,
    pub mehr: Value,
}
impl Fehler {
    pub fn neu(status: u16, text: &str) -> Self {
        Fehler { status, text: text.to_string(), mehr: Value::Null }
    }
    pub fn mit(mut self, mehr: Value) -> Self {
        self.mehr = mehr;
        self
    }
}
impl From<rusqlite::Error> for Fehler {
    fn from(e: rusqlite::Error) -> Self {
        eprintln!("Datenbank: {e}");
        Fehler::neu(500, "Das hat gerade nicht geklappt. Versuch es noch einmal.")
    }
}
impl std::fmt::Debug for Fehler {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{} {}", self.status, self.text)
    }
}
pub type Erg<T> = Result<T, Fehler>;

/// Zufallsbytes als Hex, für Sitzungen, Schlüssel und Dateinamen.
pub fn zufall(n: usize) -> String {
    let mut b = vec![0u8; n];
    std::fs::File::open("/dev/urandom").and_then(|mut f| f.read_exact(&mut b)).expect("/dev/urandom");
    hex::encode(b)
}
pub fn zufallszahl(unter: u32) -> u32 {
    let mut b = [0u8; 4];
    std::fs::File::open("/dev/urandom").and_then(|mut f| f.read_exact(&mut b)).expect("/dev/urandom");
    u32::from_le_bytes(b) % unter
}

pub fn euro(cent: i64) -> String {
    let ganz = (cent / 100).to_string();
    let mut mit_punkt = String::new();
    for (i, z) in ganz.chars().enumerate() {
        if i > 0 && (ganz.len() - i) % 3 == 0 {
            mit_punkt.push('.');
        }
        mit_punkt.push(z);
    }
    format!("{},{:02} €", mit_punkt, cent % 100)
}

pub const LAENDER: &[(&str, &str)] = &[("DE", "Deutschland"), ("AT", "Österreich"), ("NL", "Niederlande"), ("BE", "Belgien"), ("LU", "Luxemburg"), ("FR", "Frankreich"), ("DK", "Dänemark"), ("IT", "Italien"), ("ES", "Spanien"), ("PL", "Polen")];

#[derive(Clone, Debug)]
pub struct Regeln {
    pub silber_ab: i64,
    pub gold_ab: i64,
    pub rabatt_prozent: i64,
    pub frueher_stunden: i64,
    pub reserv_stunden: i64,
    pub tasche_minuten: i64,
    pub kasse_minuten: i64,
    pub frei_ab: i64,
    pub versand: i64,
    pub versand_eu: i64,
}
impl Regeln {
    pub fn lies(c: &Connection) -> rusqlite::Result<Regeln> {
        let mut m: HashMap<String, i64> = HashMap::new();
        let mut st = c.prepare("SELECT schluessel, wert FROM regeln")?;
        let zeilen = st.query_map([], |z| Ok((z.get::<_, String>(0)?, z.get::<_, i64>(1)?)))?;
        for z in zeilen {
            let (k, v) = z?;
            m.insert(k, v);
        }
        let g = |k: &str| m.get(k).copied().unwrap_or_else(|| crate::db::REGELN.iter().find(|(n, _)| *n == k).map(|(_, v)| *v).unwrap_or(0));
        Ok(Regeln {
            silber_ab: g("silber_ab"),
            gold_ab: g("gold_ab"),
            rabatt_prozent: g("rabatt_prozent"),
            frueher_stunden: g("frueher_stunden"),
            reserv_stunden: g("reserv_stunden"),
            tasche_minuten: g("tasche_minuten"),
            kasse_minuten: g("kasse_minuten"),
            frei_ab: g("frei_ab"),
            versand: g("versand"),
            versand_eu: g("versand_eu"),
        })
    }
    /// 0 Bronze, 1 Silber, 2 Gold
    pub fn stufe(&self, kaeufe: i64) -> i64 {
        if kaeufe >= self.gold_ab {
            2
        } else if kaeufe >= self.silber_ab {
            1
        } else {
            0
        }
    }
    pub fn rabatt(&self, stufe: i64) -> i64 {
        if stufe >= 1 { self.rabatt_prozent } else { 0 }
    }
    pub fn frueh(&self, stufe: i64) -> i64 {
        if stufe >= 2 { self.frueher_stunden * 3600 } else { 0 }
    }
    pub fn json(&self) -> Value {
        json!({ "silberAb": self.silber_ab, "goldAb": self.gold_ab, "rabatt": self.rabatt_prozent, "frueherStunden": self.frueher_stunden, "reservStunden": self.reserv_stunden,
                "tascheMinuten": self.tasche_minuten, "kasseMinuten": self.kasse_minuten, "freiAb": self.frei_ab, "versand": self.versand, "versandEu": self.versand_eu })
    }
}

/// Preis nach Rang-Nachlass, kaufmännisch auf den Cent gerundet.
pub fn preis_mit_rabatt(preis: i64, prozent: i64) -> i64 {
    (preis * (100 - prozent) + 50) / 100
}

pub const STUFEN: [&str; 3] = ["Bronze", "Silber", "Gold"];

/// Stände, in denen eine Bestellung als Kauf zählt. Erst Storno oder Erstattung nehmen den Kauf wieder aus der Zählung.
pub const ZAEHLT: &str = "('bezahlt', 'versendet', 'zugestellt', 'rueckgabe')";
/// So lange nach der Zustellung lässt sich eine Rückgabe anmelden. Ohne Zustellvermerk zählt der Versand plus zwei Tage Laufzeit.
pub const RUECKGABE_TAGE: i64 = 14;

/// Wer fragt: Sitzung, Kunde (falls angemeldet), gezählte Käufe und Rang.
#[derive(Clone, Debug)]
pub struct Wer {
    pub sitzung: String,
    pub kunde: Option<i64>,
    pub mail: Option<String>,
    pub name: String,
    pub kaeufe: i64,
    pub stufe: i64,
    pub entwurf: bool,
}

/// Ein Kauf ist eine bezahlte Bestellung, egal wie viele Teile darin liegen. Dazu kommen vom Owner angerechnete Käufe.
pub fn kaeufe_von(c: &Connection, kunde: i64) -> rusqlite::Result<i64> {
    c.query_row(
        &format!("SELECT (SELECT COUNT(*) FROM bestellungen WHERE kunde_id = ?1 AND status IN {ZAEHLT}) + COALESCE((SELECT gutschrift FROM kunden WHERE id = ?1), 0)"),
        params![kunde],
        |z| z.get(0),
    )
}

pub fn wer(c: &Connection, sitzung: &str, r: &Regeln) -> rusqlite::Result<Wer> {
    let (kunde, vorfuehr): (Option<i64>, Option<i64>) =
        c.query_row("SELECT kunde_id, entwurf_kaeufe FROM sitzungen WHERE id = ?1", params![sitzung], |z| Ok((z.get(0)?, z.get(1)?))).optional()?.unwrap_or((None, None));
    let mut mail = None;
    let mut name = String::new();
    let mut echte = 0;
    if let Some(k) = kunde {
        if let Some((m, n)) = c.query_row("SELECT mail, name FROM kunden WHERE id = ?1", params![k], |z| Ok((z.get::<_, String>(0)?, z.get::<_, String>(1)?))).optional()? {
            mail = Some(m);
            name = n;
            echte = kaeufe_von(c, k)?;
        }
    }
    let kaeufe = vorfuehr.unwrap_or(echte);
    Ok(Wer { sitzung: sitzung.to_string(), kunde: if mail.is_some() { kunde } else { None }, mail, name, kaeufe, stufe: r.stufe(kaeufe), entwurf: vorfuehr.is_some() })
}

/// Reservieren gibt es nur für Gold. Zählt ein Kauf nicht mehr und der Kunde fällt darunter, ist seine laufende Reservierung weg.
pub fn pruefe_halt_kunde(c: &Connection, kunde: i64, jetzt: i64) -> rusqlite::Result<()> {
    let r = Regeln::lies(c)?;
    if r.stufe(kaeufe_von(c, kunde)?) < 2 {
        c.execute("UPDATE teile SET halt_kunde = NULL, halt_bis = NULL WHERE halt_kunde = ?1", params![kunde])?;
        c.execute("UPDATE reservierungen SET teil_id = NULL WHERE kunde_id = ?1 AND bis > ?2", params![kunde, jetzt])?;
    }
    Ok(())
}

/// Dasselbe, ausgehend von einer Bestellung (nach Storno oder Erstattung).
pub fn pruefe_halt(c: &Connection, bestellung: i64, jetzt: i64) -> rusqlite::Result<()> {
    let kunde: Option<i64> = c.query_row("SELECT kunde_id FROM bestellungen WHERE id = ?1", params![bestellung], |z| z.get(0)).optional()?.flatten();
    match kunde {
        Some(k) => pruefe_halt_kunde(c, k, jetzt),
        None => Ok(()),
    }
}

/// Abgelaufenes freigeben: offene Bestellungen nach der Frist, Sperren der Tasche, Reservierungen.
pub fn raeume_auf(c: &Connection, jetzt: i64) -> rusqlite::Result<()> {
    c.execute("UPDATE bestellungen SET status = 'verfallen' WHERE status = 'offen' AND frist < ?1", params![jetzt])?;
    c.execute(
        "UPDATE teile SET bestellung_id = NULL WHERE status != 'verkauft' AND bestellung_id IS NOT NULL
         AND bestellung_id IN (SELECT id FROM bestellungen WHERE status IN ('verfallen', 'storniert', 'abgebrochen'))",
        [],
    )?;
    c.execute("UPDATE teile SET sperre_sitzung = NULL, sperre_bis = NULL WHERE sperre_bis IS NOT NULL AND sperre_bis < ?1", params![jetzt])?;
    c.execute("UPDATE teile SET halt_kunde = NULL, halt_bis = NULL WHERE halt_bis IS NOT NULL AND halt_bis < ?1", params![jetzt])?;
    c.execute("DELETE FROM codes WHERE bis < ?1", params![jetzt - 3600])?;
    Ok(())
}

pub struct TeilZ {
    pub id: i64,
    pub kennung: String,
    pub drop_id: i64,
    pub drop_nr: i64,
    pub drop_start: i64,
    pub marke: String,
    pub name: String,
    pub preis: i64,
    pub alt_preis: Option<i64>,
    pub groesse: String,
    pub kat: String,
    pub zustand: i64,
    pub marker: Option<String>,
    pub bild: String,
    pub bild_klein: String,
    pub bild_b: i64,
    pub bild_h: i64,
    pub bildtext: String,
    pub beschreibung: String,
    pub mass_wort: String,
    pub mass_cm: i64,
    pub mass_y: Option<f64>,
    pub mass_x0: Option<f64>,
    pub mass_x1: Option<f64>,
    pub mass_w: Option<f64>,
    pub laenge: Option<i64>,
    pub status: String,
    pub sperre_sitzung: Option<String>,
    pub sperre_bis: Option<i64>,
    pub halt_kunde: Option<i64>,
    pub halt_bis: Option<i64>,
    pub bestellung_id: Option<i64>,
    pub reihenfolge: i64,
    pub aufrufe: i64,
    pub angelegt: i64,
    pub demo: i64,
    pub fotos: String,
    pub masse: String,
    pub einkauf: Option<i64>,
    /// Messlinie der Länge am Bild als JSON {"y0", "y1"} in Prozent der Bildhöhe; leer, wenn keine gesetzt ist
    pub laenge_linie: String,
}

pub const TEIL_SQL: &str = "SELECT t.id, t.kennung, t.drop_id, d.nr, d.start, t.marke, t.name, t.preis, t.alt_preis, t.groesse, t.kat, t.zustand, t.marker,
  t.bild, t.bild_klein, t.bild_b, t.bild_h, t.bildtext, t.beschreibung, t.mass_wort, t.mass_cm, t.mass_y, t.mass_x0, t.mass_x1, t.mass_w, t.laenge, t.status,
  t.sperre_sitzung, t.sperre_bis, t.halt_kunde, t.halt_bis, t.bestellung_id, t.reihenfolge, t.aufrufe, t.angelegt, t.demo, t.fotos, t.masse, t.einkauf, t.laenge_linie
  FROM teile t JOIN drops d ON d.id = t.drop_id";

pub fn teil_aus(z: &rusqlite::Row) -> rusqlite::Result<TeilZ> {
    Ok(TeilZ {
        id: z.get(0)?,
        kennung: z.get(1)?,
        drop_id: z.get(2)?,
        drop_nr: z.get(3)?,
        drop_start: z.get(4)?,
        marke: z.get(5)?,
        name: z.get(6)?,
        preis: z.get(7)?,
        alt_preis: z.get(8)?,
        groesse: z.get(9)?,
        kat: z.get(10)?,
        zustand: z.get(11)?,
        marker: z.get(12)?,
        bild: z.get(13)?,
        bild_klein: z.get(14)?,
        bild_b: z.get(15)?,
        bild_h: z.get(16)?,
        bildtext: z.get(17)?,
        beschreibung: z.get(18)?,
        mass_wort: z.get(19)?,
        mass_cm: z.get(20)?,
        mass_y: z.get(21)?,
        mass_x0: z.get(22)?,
        mass_x1: z.get(23)?,
        mass_w: z.get(24)?,
        laenge: z.get(25)?,
        status: z.get(26)?,
        sperre_sitzung: z.get(27)?,
        sperre_bis: z.get(28)?,
        halt_kunde: z.get(29)?,
        halt_bis: z.get(30)?,
        bestellung_id: z.get(31)?,
        reihenfolge: z.get(32)?,
        aufrufe: z.get(33)?,
        angelegt: z.get(34)?,
        demo: z.get(35)?,
        fotos: z.get(36)?,
        masse: z.get(37)?,
        einkauf: z.get(38)?,
        laenge_linie: z.get(39)?,
    })
}

pub fn teil_nach_kennung(c: &Connection, kennung: &str) -> rusqlite::Result<Option<TeilZ>> {
    c.query_row(&format!("{TEIL_SQL} WHERE t.kennung = ?1"), params![kennung], teil_aus).optional()
}

/// Wie ein Teil für den Fragenden gerade steht.
pub struct Lage {
    /// frei | tasche (in meiner Tasche, gesperrt) | fremd (andere Tasche oder gerade an der Kasse) | reserviert (von jemand anderem) | verkauft
    pub wort: &'static str,
    pub bis: Option<i64>,
    pub mein_halt: Option<i64>,
}

pub fn lage(t: &TeilZ, w: &Wer, jetzt: i64) -> Lage {
    if t.status == "verkauft" {
        return Lage { wort: "verkauft", bis: None, mein_halt: None };
    }
    if t.bestellung_id.is_some() {
        return Lage { wort: "fremd", bis: None, mein_halt: None };
    }
    let mut mein_halt = None;
    if let (Some(k), Some(b)) = (t.halt_kunde, t.halt_bis) {
        if b > jetzt {
            if Some(k) == w.kunde {
                mein_halt = Some(b);
            } else {
                return Lage { wort: "reserviert", bis: Some(b), mein_halt: None };
            }
        }
    }
    if let (Some(s), Some(b)) = (&t.sperre_sitzung, t.sperre_bis) {
        if b > jetzt {
            if *s == w.sitzung {
                return Lage { wort: "tasche", bis: Some(b), mein_halt };
            }
            return Lage { wort: "fremd", bis: Some(b), mein_halt: None };
        }
    }
    Lage { wort: "frei", bis: None, mein_halt }
}

/// Darf der Fragende dieses Teil jetzt nehmen (in die Tasche, reservieren, bestellen)?
fn nehmbar(t: &TeilZ, w: &Wer, r: &Regeln, jetzt: i64) -> Result<(), &'static str> {
    if t.status == "entwurf" || t.demo == 1 {
        return Err("Dieses Teil gibt es nicht.");
    }
    if t.drop_start - r.frueh(w.stufe) > jetzt {
        return Err("Dieser Drop ist noch nicht offen.");
    }
    match lage(t, w, jetzt).wort {
        "verkauft" => Err("Schon verkauft. Jedes Teil gibt es nur einmal."),
        "reserviert" => Err("Dieses Teil ist gerade reserviert."),
        "fremd" => Err("Liegt gerade in einer anderen Tasche. Wenn es dort nicht gekauft wird, ist es gleich wieder frei."),
        _ => Ok(()),
    }
}

pub fn teil_json(t: &TeilZ, w: &Wer, r: &Regeln, jetzt: i64) -> Value {
    let l = lage(t, w, jetzt);
    let mass = match (t.mass_y, t.mass_x0, t.mass_x1) {
        (Some(y), Some(x0), Some(x1)) if t.mass_cm > 0 => json!({ "wort": t.mass_wort, "cm": t.mass_cm, "y": y, "x0": x0, "x1": x1, "w": t.mass_w.unwrap_or(0.0) }),
        _ if t.mass_cm > 0 => json!({ "wort": t.mass_wort, "cm": t.mass_cm }),
        _ => Value::Null,
    };
    json!({
        "id": t.kennung, "marke": t.marke, "name": t.name, "preis": t.preis, "alt": t.alt_preis,
        "groesse": t.groesse, "kat": t.kat, "zustand": t.zustand, "marker": t.marker,
        "bild": t.bild, "bildKlein": t.bild_klein, "b": t.bild_b, "h": t.bild_h, "bildtext": t.bildtext, "beschreibung": t.beschreibung,
        "mass": mass, "laenge": t.laenge, "drop": t.drop_nr, "dropStart": t.drop_start,
        "fotos": serde_json::from_str::<Value>(&t.fotos).unwrap_or_else(|_| json!([])),
        "masse": serde_json::from_str::<Value>(&t.masse).unwrap_or_else(|_| json!([])),
        "laengeLinie": serde_json::from_str::<Value>(&t.laenge_linie).unwrap_or(Value::Null),
        "frueh": t.drop_start > jetzt,
        "lage": l.wort, "bis": l.bis, "meinHalt": l.mein_halt,
        "meinPreis": preis_mit_rabatt(t.preis, if w.kunde.is_some() { r.rabatt(w.stufe) } else { 0 }),
    })
}

/// Alles, was die Ladenseiten zum Zeichnen brauchen.
pub fn laden(c: &Connection, w: &Wer, r: &Regeln, jetzt: i64) -> rusqlite::Result<Value> {
    let frueh = r.frueh(w.stufe);
    let mut st = c.prepare("SELECT id, nr, titel, start, notiz FROM drops WHERE demo = 0 ORDER BY start DESC")?;
    let drops: Vec<(i64, i64, String, i64, String)> = st.query_map([], |z| Ok((z.get(0)?, z.get(1)?, z.get(2)?, z.get(3)?, z.get(4)?)))?.collect::<Result<_, _>>()?;
    let aktuell = drops.iter().find(|d| d.3 - frueh <= jetzt);
    let oeffentlich = drops.iter().find(|d| d.3 <= jetzt);
    let naechster = drops.iter().filter(|d| d.3 > jetzt).min_by_key(|d| d.3);

    let mut st = c.prepare(&format!("{TEIL_SQL} WHERE t.status IN ('frei', 'verkauft') AND t.demo = 0 AND d.start - ?1 <= ?2 ORDER BY d.start DESC, t.reihenfolge, t.id"))?;
    let alle: Vec<TeilZ> = st.query_map(params![frueh, jetzt], teil_aus)?.collect::<Result<_, _>>()?;
    let zeig_verkauft = |t: &TeilZ| Some(t.drop_id) == aktuell.map(|d| d.0) || Some(t.drop_id) == oeffentlich.map(|d| d.0);
    let teile: Vec<Value> = alle.iter().filter(|t| t.status == "frei" || zeig_verkauft(t)).map(|t| teil_json(t, w, r, jetzt)).collect();

    let drop_json = |d: &(i64, i64, String, i64, String)| -> rusqlite::Result<Value> {
        let (gesamt, rest): (i64, i64) = c.query_row(
            "SELECT COUNT(*), COALESCE(SUM(status = 'frei' AND bestellung_id IS NULL), 0) FROM teile WHERE drop_id = ?1 AND status IN ('frei', 'verkauft')",
            params![d.0],
            |z| Ok((z.get(0)?, z.get(1)?)),
        )?;
        Ok(json!({ "nr": d.1, "titel": d.2, "start": d.3, "notiz": d.4, "gesamt": gesamt, "rest": rest, "frueh": d.3 > jetzt }))
    };

    let mut st = c.prepare(&format!("{TEIL_SQL} JOIN tasche x ON x.teil_id = t.id WHERE x.sitzung = ?1 ORDER BY x.angelegt"))?;
    let tasche: Vec<Value> = st.query_map(params![w.sitzung], teil_aus)?.collect::<Result<Vec<TeilZ>, _>>()?.iter().map(|t| teil_json(t, w, r, jetzt)).collect();

    // Reservierungen des Kunden: die laufende und die Drops, in denen sie aufgebraucht ist
    let mut reservierung = Value::Null;
    let mut reservierungen: Vec<Value> = vec![];
    let mut verbraucht: Vec<i64> = vec![];
    if let Some(k) = w.kunde {
        let mut st = c.prepare(
            "SELECT d.nr, r.bis, t.kennung, t.status, t.halt_kunde FROM reservierungen r JOIN drops d ON d.id = r.drop_id LEFT JOIN teile t ON t.id = r.teil_id WHERE r.kunde_id = ?1",
        )?;
        let zeilen = st.query_map(params![k], |z| Ok((z.get::<_, i64>(0)?, z.get::<_, i64>(1)?, z.get::<_, Option<String>>(2)?, z.get::<_, Option<String>>(3)?, z.get::<_, Option<i64>>(4)?)))?;
        for z in zeilen {
            let (nr, bis, kennung, status, halt) = z?;
            if bis <= jetzt || status.as_deref() == Some("verkauft") {
                verbraucht.push(nr);
            } else if let (Some(kn), Some(h)) = (kennung, halt) {
                if h == k {
                    reservierung = json!({ "id": kn, "bis": bis, "drop": nr });
                    reservierungen.push(reservierung.clone());
                }
            }
        }
    }

    let offen: Option<(String, String, i64, i64)> = c
        .query_row("SELECT nr, schluessel, frist, summe FROM bestellungen WHERE sitzung = ?1 AND status = 'offen' AND frist > ?2 ORDER BY id DESC LIMIT 1", params![w.sitzung, jetzt], |z| {
            Ok((z.get(0)?, z.get(1)?, z.get(2)?, z.get(3)?))
        })
        .optional()?;

    Ok(json!({
        "jetzt": jetzt,
        "drop": match oeffentlich.or(aktuell) { Some(d) => drop_json(d)?, None => Value::Null },
        "naechster": match naechster {
            Some(d) => {
                let teile: i64 = c.query_row("SELECT COUNT(*) FROM teile WHERE drop_id = ?1 AND status = 'frei' AND demo = 0", params![d.0], |z| z.get(0))?;
                let gold_ab = d.3 - r.frueher_stunden * 3600;
                json!({ "nr": d.1, "start": d.3, "notiz": d.4, "offenFuerMich": d.3 - frueh <= jetzt, "teile": teile, "goldAb": gold_ab, "goldOffen": gold_ab <= jetzt })
            }
            None => Value::Null,
        },
        "teile": teile,
        "tasche": tasche,
        "ich": {
            "angemeldet": w.kunde.is_some() && !w.entwurf,
            "mail": if w.entwurf { None } else { w.mail.clone() },
            "name": w.name, "kaeufe": w.kaeufe, "stufe": w.stufe,
            "rabatt": if w.kunde.is_some() { r.rabatt(w.stufe) } else { 0 },
            "reservierung": reservierung, "reservierungen": reservierungen, "reservVerbraucht": verbraucht, "entwurf": w.entwurf,
        },
        "offen": offen.map(|o| json!({ "nr": o.0, "k": o.1, "frist": o.2, "summe": o.3 })),
        "regeln": r.json(),
    }))
}

const MAX_TASCHE: i64 = 6;

/// Legt ein Teil in die Tasche und sperrt es für diese Sitzung.
pub fn in_tasche(c: &Connection, w: &Wer, kennung: &str, r: &Regeln, jetzt: i64) -> Erg<()> {
    let tx = c.unchecked_transaction()?;
    raeume_auf(&tx, jetzt)?;
    let t = teil_nach_kennung(&tx, kennung)?.ok_or_else(|| Fehler::neu(404, "Dieses Teil gibt es nicht."))?;
    nehmbar(&t, w, r, jetzt).map_err(|e| Fehler::neu(409, e))?;
    let n: i64 = tx.query_row("SELECT COUNT(*) FROM tasche WHERE sitzung = ?1 AND teil_id != ?2", params![w.sitzung, t.id], |z| z.get(0))?;
    if n >= MAX_TASCHE {
        return Err(Fehler::neu(409, "In die Tasche passen höchstens sechs Teile."));
    }
    tx.execute("UPDATE teile SET sperre_sitzung = ?1, sperre_bis = ?2 WHERE id = ?3", params![w.sitzung, jetzt + r.tasche_minuten * 60, t.id])?;
    tx.execute("INSERT OR IGNORE INTO tasche (sitzung, teil_id, angelegt) VALUES (?1, ?2, ?3)", params![w.sitzung, t.id, jetzt])?;
    tx.commit()?;
    Ok(())
}

pub fn aus_tasche(c: &Connection, w: &Wer, kennung: &str) -> Erg<()> {
    let tx = c.unchecked_transaction()?;
    if let Some(t) = teil_nach_kennung(&tx, kennung)? {
        tx.execute("DELETE FROM tasche WHERE sitzung = ?1 AND teil_id = ?2", params![w.sitzung, t.id])?;
        tx.execute("UPDATE teile SET sperre_sitzung = NULL, sperre_bis = NULL WHERE id = ?1 AND sperre_sitzung = ?2", params![t.id, w.sitzung])?;
    }
    tx.commit()?;
    Ok(())
}

/// Hebt die Reservierung auf genau diesem Teil auf. Die Frist des Drops läuft weiter; bis dahin lässt sie sich neu setzen.
pub fn hebe_auf(c: &Connection, w: &Wer, kennung: &str, jetzt: i64) -> Erg<()> {
    let kunde = w.kunde.ok_or_else(|| Fehler::neu(401, "Melde dich an, dann kannst du reservieren."))?;
    let tx = c.unchecked_transaction()?;
    if let Some(t) = teil_nach_kennung(&tx, kennung)? {
        tx.execute("UPDATE teile SET halt_kunde = NULL, halt_bis = NULL WHERE id = ?1 AND halt_kunde = ?2", params![t.id, kunde])?;
        tx.execute("UPDATE reservierungen SET teil_id = NULL WHERE kunde_id = ?1 AND teil_id = ?2 AND bis > ?3", params![kunde, t.id, jetzt])?;
    }
    tx.commit()?;
    Ok(())
}

/// Gold: ein Teil pro Drop zurücklegen. Die Frist läuft ab der ersten Reservierung im Drop und beginnt beim Umlegen nicht neu.
pub fn reserviere(c: &Connection, w: &Wer, kennung: Option<&str>, r: &Regeln, jetzt: i64) -> Erg<()> {
    let kunde = w.kunde.ok_or_else(|| Fehler::neu(401, "Melde dich an, dann kannst du reservieren."))?;
    if w.stufe < 2 {
        return Err(Fehler::neu(403, "Reservieren gibt es ab Gold."));
    }
    let tx = c.unchecked_transaction()?;
    raeume_auf(&tx, jetzt)?;
    let Some(kennung) = kennung else {
        tx.execute("UPDATE teile SET halt_kunde = NULL, halt_bis = NULL WHERE halt_kunde = ?1", params![kunde])?;
        tx.execute("UPDATE reservierungen SET teil_id = NULL WHERE kunde_id = ?1 AND bis > ?2", params![kunde, jetzt])?;
        tx.commit()?;
        return Ok(());
    };
    let t = teil_nach_kennung(&tx, kennung)?.ok_or_else(|| Fehler::neu(404, "Dieses Teil gibt es nicht."))?;
    nehmbar(&t, w, r, jetzt).map_err(|e| Fehler::neu(409, e))?;
    let alt: Option<(i64, Option<i64>, i64)> =
        tx.query_row("SELECT id, teil_id, bis FROM reservierungen WHERE kunde_id = ?1 AND drop_id = ?2", params![kunde, t.drop_id], |z| Ok((z.get(0)?, z.get(1)?, z.get(2)?))).optional()?;
    let aufgebraucht = || Fehler::neu(409, &format!("Deine Reservierung in Drop {} ist aufgebraucht. Im nächsten Drop hast du wieder eine.", t.drop_nr));
    let bis = match alt {
        None => {
            let bis = jetzt + r.reserv_stunden * 3600;
            tx.execute("INSERT INTO reservierungen (kunde_id, drop_id, teil_id, angelegt, bis) VALUES (?1, ?2, ?3, ?4, ?5)", params![kunde, t.drop_id, t.id, jetzt, bis])?;
            bis
        }
        Some((id, altes, bis)) => {
            if bis <= jetzt {
                return Err(aufgebraucht());
            }
            if let Some(a) = altes {
                let status: String = tx.query_row("SELECT status FROM teile WHERE id = ?1", params![a], |z| z.get(0))?;
                if status == "verkauft" {
                    return Err(aufgebraucht());
                }
                tx.execute("UPDATE teile SET halt_kunde = NULL, halt_bis = NULL WHERE id = ?1 AND halt_kunde = ?2", params![a, kunde])?;
            }
            tx.execute("UPDATE reservierungen SET teil_id = ?1 WHERE id = ?2", params![t.id, id])?;
            bis
        }
    };
    tx.execute("UPDATE teile SET halt_kunde = ?1, halt_bis = ?2 WHERE id = ?3", params![kunde, bis, t.id])?;
    tx.commit()?;
    Ok(())
}

#[derive(Clone, Debug, Default)]
pub struct Adresse {
    pub mail: String,
    pub name: String,
    pub strasse: String,
    pub plz: String,
    pub ort: String,
    pub land: String,
}

pub fn mail_gueltig(m: &str) -> bool {
    let m = m.trim();
    let Some((vor, nach)) = m.split_once('@') else { return false };
    !vor.is_empty() && m.len() <= 200 && !m.contains(char::is_whitespace) && nach.contains('.') && !nach.starts_with('.') && nach.rsplit('.').next().is_some_and(|e| e.len() >= 2) && !nach.contains('@')
}

fn pruefe_adresse(a: &Adresse) -> Erg<()> {
    let feld = |f: &str, text: &str| Fehler::neu(400, text).mit(json!({ "feld": f }));
    if !mail_gueltig(&a.mail) {
        return Err(feld("mail", "Die E-Mail-Adresse stimmt so nicht."));
    }
    if a.name.trim().chars().count() < 3 || !a.name.trim().contains(' ') {
        return Err(feld("name", "Bitte Vor- und Nachname."));
    }
    if a.strasse.trim().chars().count() < 4 || !a.strasse.chars().any(|z| z.is_ascii_digit()) {
        return Err(feld("strasse", "Bitte Straße mit Hausnummer."));
    }
    if !LAENDER.iter().any(|(k, _)| *k == a.land) {
        return Err(feld("land", "In dieses Land verschicken wir noch nicht."));
    }
    let plz = a.plz.trim();
    let plz_ok = if a.land == "DE" { plz.len() == 5 && plz.chars().all(|z| z.is_ascii_digit()) } else { (3..=10).contains(&plz.len()) };
    if !plz_ok {
        return Err(feld("plz", if a.land == "DE" { "In Deutschland hat die Postleitzahl fünf Ziffern." } else { "Die Postleitzahl stimmt so nicht." }));
    }
    if a.ort.trim().chars().count() < 2 {
        return Err(feld("ort", "Bitte den Ort eintragen."));
    }
    if [&a.name, &a.strasse, &a.ort].iter().any(|s| s.chars().count() > 120) {
        return Err(Fehler::neu(400, "Eine Angabe ist zu lang."));
    }
    Ok(())
}

#[derive(Debug)]
pub struct Bestellt {
    pub id: i64,
    pub nr: String,
    pub schluessel: String,
    pub summe: i64,
    pub frist: i64,
}

/// Macht aus der Tasche eine offene Bestellung und bindet die Teile daran, bis bezahlt ist oder die Frist endet.
pub fn bestelle(c: &Connection, w: &Wer, a: &Adresse, zahlung: &str, test: bool, r: &Regeln, jetzt: i64) -> Erg<Bestellt> {
    let mut a = a.clone();
    if let (Some(_), Some(m), false) = (w.kunde, &w.mail, w.entwurf) {
        a.mail = m.clone();
    }
    a.mail = a.mail.trim().to_lowercase();
    pruefe_adresse(&a)?;
    let tx = c.unchecked_transaction()?;
    raeume_auf(&tx, jetzt)?;
    let teile: Vec<TeilZ> = {
        let mut st = tx.prepare(&format!("{TEIL_SQL} JOIN tasche x ON x.teil_id = t.id WHERE x.sitzung = ?1 ORDER BY x.angelegt"))?;
        st.query_map(params![w.sitzung], teil_aus)?.collect::<Result<_, _>>()?
    };
    if teile.is_empty() {
        return Err(Fehler::neu(400, "Deine Tasche ist leer."));
    }
    let weg: Vec<&TeilZ> = teile.iter().filter(|t| nehmbar(t, w, r, jetzt).is_err()).collect();
    if !weg.is_empty() {
        for t in &weg {
            tx.execute("DELETE FROM tasche WHERE sitzung = ?1 AND teil_id = ?2", params![w.sitzung, t.id])?;
        }
        let namen: Vec<String> = weg.iter().map(|t| format!("{} {}", t.marke, t.name)).collect();
        let ids: Vec<&str> = weg.iter().map(|t| t.kennung.as_str()).collect();
        tx.commit()?;
        return Err(Fehler::neu(409, &format!("Nicht mehr zu haben: {}. Wir haben es aus deiner Tasche genommen.", namen.join(", "))).mit(json!({ "weg": ids })));
    }
    // Der Rang-Nachlass gilt nur für angemeldete Kunden. Ohne Anmeldung zählt der Kauf trotzdem für die Adresse.
    let (kunde, stufe) = match w.kunde {
        Some(k) => (k, w.stufe),
        None => {
            tx.execute("INSERT OR IGNORE INTO kunden (mail, name, angelegt) VALUES (?1, ?2, ?3)", params![a.mail, a.name.trim(), jetzt])?;
            (tx.query_row("SELECT id FROM kunden WHERE mail = ?1", params![a.mail], |z| z.get(0))?, 0)
        }
    };
    tx.execute("UPDATE kunden SET name = ?1 WHERE id = ?2 AND name = ''", params![a.name.trim(), kunde])?;
    let prozent = r.rabatt(stufe);
    let zwischensumme: i64 = teile.iter().map(|t| t.preis).sum();
    let waren: i64 = teile.iter().map(|t| preis_mit_rabatt(t.preis, prozent)).sum();
    let versand = if a.land == "DE" { if waren >= r.frei_ab { 0 } else { r.versand } } else { r.versand_eu };
    let summe = waren + versand;
    let frist = jetzt + r.kasse_minuten * 60;
    let schluessel = zufall(16);
    tx.execute(
        "INSERT INTO bestellungen (nr, schluessel, kunde_id, sitzung, status, mail, name, strasse, plz, ort, land, zwischensumme, rabatt, versand, summe, stufe, zahlung, angelegt, frist, test)
         VALUES ('', ?1, ?2, ?3, 'offen', ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18)",
        params![schluessel, kunde, w.sitzung, a.mail, a.name.trim(), a.strasse.trim(), a.plz.trim(), a.ort.trim(), a.land, zwischensumme, zwischensumme - waren, versand, summe, stufe, zahlung, jetzt, frist, test as i64],
    )?;
    let id = tx.last_insert_rowid();
    let nr = format!("TVM-{}", 10000 + crate::db::naechste_nummer(&tx)?);
    tx.execute("UPDATE bestellungen SET nr = ?1 WHERE id = ?2", params![nr, id])?;
    for t in &teile {
        tx.execute("INSERT INTO posten (bestellung_id, teil_id, marke, name, preis, bezahlt_preis) VALUES (?1, ?2, ?3, ?4, ?5, ?6)", params![id, t.id, t.marke, t.name, t.preis, preis_mit_rabatt(t.preis, prozent)])?;
        tx.execute("UPDATE teile SET bestellung_id = ?1, sperre_sitzung = NULL, sperre_bis = NULL WHERE id = ?2", params![id, t.id])?;
    }
    tx.execute("DELETE FROM tasche WHERE sitzung = ?1", params![w.sitzung])?;
    tx.commit()?;
    Ok(Bestellt { id, nr, schluessel, summe, frist })
}

/// Bricht eine offene Bestellung ab und legt die Teile zurück in die Tasche.
pub fn brich_ab(c: &Connection, w: &Wer, nr: &str, r: &Regeln, jetzt: i64) -> Erg<()> {
    let tx = c.unchecked_transaction()?;
    let id: Option<i64> = tx.query_row("SELECT id FROM bestellungen WHERE nr = ?1 AND sitzung = ?2 AND status = 'offen'", params![nr, w.sitzung], |z| z.get(0)).optional()?;
    let Some(id) = id else { return Err(Fehler::neu(404, "Diese Bestellung ist nicht mehr offen.")) };
    tx.execute("UPDATE bestellungen SET status = 'abgebrochen' WHERE id = ?1", params![id])?;
    let mut st = tx.prepare("SELECT teil_id FROM posten WHERE bestellung_id = ?1")?;
    let ids: Vec<i64> = st.query_map(params![id], |z| z.get(0))?.collect::<Result<_, _>>()?;
    drop(st);
    for t in ids {
        tx.execute("UPDATE teile SET bestellung_id = NULL, sperre_sitzung = ?1, sperre_bis = ?2 WHERE id = ?3 AND status != 'verkauft'", params![w.sitzung, jetzt + r.tasche_minuten * 60, t])?;
        tx.execute("INSERT OR IGNORE INTO tasche (sitzung, teil_id, angelegt) VALUES (?1, ?2, ?3)", params![w.sitzung, t, jetzt])?;
    }
    tx.commit()?;
    Ok(())
}

/// Bis wann sich eine Bestellung zurückgeben lässt; None, wenn sie noch nicht verschickt ist.
pub fn rueckgabe_bis(versendet: Option<i64>, zugestellt: Option<i64>) -> Option<i64> {
    match (zugestellt, versendet) {
        (Some(z), _) => Some(z + RUECKGABE_TAGE * 86400),
        (None, Some(v)) => Some(v + (RUECKGABE_TAGE + 2) * 86400),
        _ => None,
    }
}

/// Der Kunde meldet eine Rückgabe an. Geht nach dem Versand und innerhalb der Frist; der Kauf zählt weiter, bis erstattet ist.
pub fn melde_rueckgabe(c: &Connection, kunde: i64, nr: &str, grund: &str, owner_mail: Option<&str>, jetzt: i64) -> Erg<()> {
    let tx = c.unchecked_transaction()?;
    let (id, status, mail, name, versendet, zugestellt): (i64, String, String, String, Option<i64>, Option<i64>) = tx
        .query_row("SELECT id, status, mail, name, versendet, zugestellt FROM bestellungen WHERE nr = ?1 AND kunde_id = ?2", params![nr, kunde], |z| Ok((z.get(0)?, z.get(1)?, z.get(2)?, z.get(3)?, z.get(4)?, z.get(5)?)))
        .optional()?
        .ok_or_else(|| Fehler::neu(404, "Diese Bestellung gibt es nicht."))?;
    if status == "rueckgabe" {
        return Ok(());
    }
    if status != "versendet" && status != "zugestellt" {
        return Err(Fehler::neu(409, "Eine Rückgabe geht, sobald das Paket unterwegs ist."));
    }
    if rueckgabe_bis(versendet, zugestellt).is_none_or(|bis| bis < jetzt) {
        return Err(Fehler::neu(409, &format!("Die {RUECKGABE_TAGE} Tage für die Rückgabe sind vorbei.")));
    }
    let grund: String = grund.trim().chars().take(400).collect();
    tx.execute("UPDATE bestellungen SET status = 'rueckgabe', rueckgabe = ?1, rueckgabe_grund = ?2 WHERE id = ?3", params![jetzt, grund, id])?;
    post::lege(&tx, &mail, &format!("Rückgabe zu {nr} ist angemeldet"), &format!("Hallo {name},\n\ndeine Rückgabe zu {nr} ist angemeldet. Wir schicken dir das Rücksendeetikett. Sobald das Teil bei uns ist und stimmt, bekommst du dein Geld zurück.\n\nThe Vintage Market"), "rueckgabe", jetzt)?;
    if let Some(o) = owner_mail {
        post::lege(&tx, o, &format!("Rückgabe angemeldet: {nr}"), &format!("{name} ({mail}) möchte {nr} zurückgeben.\n\nGrund: {}", if grund.is_empty() { "nicht genannt" } else { &grund }), "owner", jetzt)?;
    }
    tx.commit()?;
    Ok(())
}

#[derive(Debug)]
pub struct Bezahlt {
    pub nr: String,
    pub neu: bool,
    pub kaeufe: i64,
    pub stufe_vorher: i64,
    pub stufe: i64,
}

/// Bucht die Zahlung: Bestellung bezahlt, Teile verkauft, Kauf gezählt, Bestätigung in den Postausgang.
/// Darf mehrfach kommen (Rückmeldung und Rückkehr des Käufers), gebucht wird einmal.
pub fn bezahle(c: &Connection, bestellung: i64, referenz: &str, r: &Regeln, owner_mail: Option<&str>, jetzt: i64) -> Erg<Bezahlt> {
    let tx = c.unchecked_transaction()?;
    let (nr, status, kunde, mail, name, summe): (String, String, i64, String, String, i64) = tx
        .query_row("SELECT nr, status, kunde_id, mail, name, summe FROM bestellungen WHERE id = ?1", params![bestellung], |z| Ok((z.get(0)?, z.get(1)?, z.get(2)?, z.get(3)?, z.get(4)?, z.get(5)?)))
        .optional()?
        .ok_or_else(|| Fehler::neu(404, "Diese Bestellung gibt es nicht."))?;
    let kaeufe = kaeufe_von(&tx, kunde)?;
    if ["bezahlt", "versendet", "zugestellt", "rueckgabe"].contains(&status.as_str()) {
        // Schon gebucht: Der Rang davor ergibt sich aus der Zahl ohne diesen Kauf.
        return Ok(Bezahlt { nr, neu: false, kaeufe, stufe_vorher: r.stufe(kaeufe - 1), stufe: r.stufe(kaeufe) });
    }
    let posten: Vec<(i64, String, String, i64)> = {
        let mut st = tx.prepare("SELECT teil_id, marke, name, bezahlt_preis FROM posten WHERE bestellung_id = ?1")?;
        st.query_map(params![bestellung], |z| Ok((z.get(0)?, z.get(1)?, z.get(2)?, z.get(3)?)))?.collect::<Result<_, _>>()?
    };
    if status != "offen" {
        // Zahlung kam nach der Frist: nur buchen, wenn jedes Teil noch frei ist. Sonst muss der Owner erstatten.
        let mut frei = status == "verfallen";
        for p in &posten {
            let (s, b): (String, Option<i64>) = tx.query_row("SELECT status, bestellung_id FROM teile WHERE id = ?1", params![p.0], |z| Ok((z.get(0)?, z.get(1)?)))?;
            frei = frei && s == "frei" && (b.is_none() || b == Some(bestellung));
        }
        if !frei {
            tx.execute("UPDATE bestellungen SET status = 'klaerung', zahlung_ref = ?1, bezahlt = ?2 WHERE id = ?3", params![referenz, jetzt, bestellung])?;
            if let Some(o) = owner_mail {
                post::lege(&tx, o, &format!("Bitte klären: Zahlung zu {nr} kam zu spät"), &format!("Für {nr} ist Geld eingegangen ({}), aber mindestens ein Teil ist inzwischen anders vergeben. Bitte erstatten oder mit {mail} klären.", euro(summe)), "owner", jetzt)?;
            }
            tx.commit()?;
            return Err(Fehler::neu(409, "Die Zahlung kam nach der Frist und ein Teil ist inzwischen vergeben. Wir melden uns und erstatten den Betrag."));
        }
    }
    tx.execute("UPDATE bestellungen SET status = 'bezahlt', bezahlt = ?1, zahlung_ref = ?2 WHERE id = ?3", params![jetzt, referenz, bestellung])?;
    for p in &posten {
        tx.execute("UPDATE teile SET status = 'verkauft', bestellung_id = ?1, sperre_sitzung = NULL, sperre_bis = NULL, halt_kunde = NULL, halt_bis = NULL WHERE id = ?2", params![bestellung, p.0])?;
        tx.execute("DELETE FROM tasche WHERE teil_id = ?1", params![p.0])?;
    }
    let nach = kaeufe + 1;
    let (vor_s, nach_s) = (r.stufe(kaeufe), r.stufe(nach));
    let liste: String = posten.iter().map(|p| format!("- {} {}: {}\n", p.1, p.2, euro(p.3))).collect();
    let rang = if nach_s > vor_s {
        format!("Mit diesem Kauf bist du {}.", STUFEN[nach_s as usize])
    } else if nach_s < 2 {
        let ziel = if nach_s == 0 { r.silber_ab } else { r.gold_ab };
        format!("Das war Kauf {nach}. Noch {} bis {}.", ziel - nach, STUFEN[(nach_s + 1) as usize])
    } else {
        format!("Das war Kauf {nach}. Du bist Gold.")
    };
    post::lege(
        &tx,
        &mail,
        &format!("Deine Bestellung {nr} bei The Vintage Market"),
        &format!("Hallo {name},\n\ndanke für deine Bestellung {nr}. Die Zahlung ist da, wir verschicken innerhalb von 48 Stunden.\n\n{liste}\nSumme: {}\n\n{rang}\n\nThe Vintage Market", euro(summe)),
        "bestellung",
        jetzt,
    )?;
    if let Some(o) = owner_mail {
        post::lege(&tx, o, &format!("Neue Bestellung {nr}: {}", euro(summe)), &format!("{name} ({mail}) hat bestellt:\n\n{liste}\nSumme: {}", euro(summe)), "owner", jetzt)?;
    }
    tx.commit()?;
    Ok(Bezahlt { nr, neu: true, kaeufe: nach, stufe_vorher: vor_s, stufe: nach_s })
}

#[cfg(test)]
mod pruefung {
    use super::*;
    use crate::db;

    const T0: i64 = 1_800_000_000;

    fn laden_mit_drop() -> (Connection, Regeln) {
        let c = db::im_speicher();
        c.execute("INSERT INTO drops (nr, start) VALUES (14, ?1)", params![T0 - 86400]).unwrap();
        c.execute("INSERT INTO drops (nr, start) VALUES (15, ?1)", params![T0 + 6 * 86400]).unwrap();
        for (i, (k, d, p)) in [("jacke", 1, 34900), ("tasche", 1, 74900), ("weste", 1, 9999), ("neu", 2, 20000)].iter().enumerate() {
            c.execute("INSERT INTO teile (kennung, drop_id, marke, name, preis, groesse, kat, zustand, angelegt, reihenfolge) VALUES (?1, ?2, 'Marke', ?1, ?3, 'M', 'Jacken', 9, 0, ?4)", params![k, d, p, i as i64]).unwrap();
        }
        let r = Regeln::lies(&c).unwrap();
        (c, r)
    }
    fn sitzung(c: &Connection, id: &str, kunde: Option<i64>) {
        c.execute("INSERT INTO sitzungen (id, kunde_id, angelegt, gesehen) VALUES (?1, ?2, 0, 0)", params![id, kunde]).unwrap();
    }
    fn kunde(c: &Connection, mail: &str, gutschrift: i64) -> i64 {
        c.execute("INSERT INTO kunden (mail, gutschrift, angelegt) VALUES (?1, ?2, 0)", params![mail, gutschrift]).unwrap();
        c.last_insert_rowid()
    }
    fn adresse(mail: &str) -> Adresse {
        Adresse { mail: mail.into(), name: "Ada Beispiel".into(), strasse: "Weg 1".into(), plz: "21244".into(), ort: "Buchholz".into(), land: "DE".into() }
    }

    #[test]
    fn rang_schwellen_nach_kjells_regeln() {
        let (_c, r) = laden_mit_drop();
        assert_eq!([0, 1, 2, 4, 5, 9].map(|n| r.stufe(n)), [0, 0, 1, 1, 2, 2]);
        assert_eq!([r.rabatt(0), r.rabatt(1), r.rabatt(2)], [0, 10, 10]);
        assert_eq!([r.frueh(0), r.frueh(1), r.frueh(2)], [0, 0, 24 * 3600]);
    }

    #[test]
    fn nachlass_rundet_auf_den_cent() {
        assert_eq!(preis_mit_rabatt(74900, 10), 67410);
        assert_eq!(preis_mit_rabatt(9999, 10), 8999); // 89,991 → 89,99
        assert_eq!(preis_mit_rabatt(9995, 10), 8996); // 89,955 → 89,96
        assert_eq!(preis_mit_rabatt(34900, 0), 34900);
        assert_eq!(euro(1234567), "12.345,67 €");
        assert_eq!(euro(490), "4,90 €");
    }

    #[test]
    fn ein_teil_liegt_nur_in_einer_tasche() {
        let (c, r) = laden_mit_drop();
        sitzung(&c, "a", None);
        sitzung(&c, "b", None);
        let (a, b) = (wer(&c, "a", &r).unwrap(), wer(&c, "b", &r).unwrap());
        in_tasche(&c, &a, "jacke", &r, T0).unwrap();
        assert_eq!(in_tasche(&c, &b, "jacke", &r, T0 + 60).unwrap_err().status, 409);
        // nach 15 Minuten ist die Sperre abgelaufen
        in_tasche(&c, &b, "jacke", &r, T0 + 15 * 60 + 1).unwrap();
        let sicht = laden(&c, &a, &r, T0 + 15 * 60 + 2).unwrap();
        let jacke = sicht["teile"].as_array().unwrap().iter().find(|t| t["id"] == "jacke").unwrap();
        assert_eq!(jacke["lage"], "fremd");
    }

    #[test]
    fn frueher_zugang_nur_fuer_gold() {
        let (c, r) = laden_mit_drop();
        let gold = kunde(&c, "gold@x.de", 5);
        let silber = kunde(&c, "silber@x.de", 2);
        sitzung(&c, "g", Some(gold));
        sitzung(&c, "s", Some(silber));
        let (g, s) = (wer(&c, "g", &r).unwrap(), wer(&c, "s", &r).unwrap());
        assert_eq!((g.stufe, s.stufe), (2, 1));
        let vorabend = T0 + 6 * 86400 - 23 * 3600; // 23 Stunden vor Drop 15
        let ids = |w: &Wer, t: i64| -> Vec<String> { laden(&c, w, &r, t).unwrap()["teile"].as_array().unwrap().iter().map(|x| x["id"].as_str().unwrap().to_string()).collect() };
        assert!(ids(&g, vorabend).contains(&"neu".to_string()));
        assert!(!ids(&s, vorabend).contains(&"neu".to_string()));
        assert_eq!(in_tasche(&c, &s, "neu", &r, vorabend).unwrap_err().status, 409);
        in_tasche(&c, &g, "neu", &r, vorabend).unwrap();
        // 25 Stunden vorher ist auch Gold noch draußen
        assert!(!ids(&g, T0 + 6 * 86400 - 25 * 3600).contains(&"neu".to_string()));
        // nach dem Start sehen es alle
        assert!(ids(&s, T0 + 6 * 86400 + 1).contains(&"neu".to_string()));
    }

    #[test]
    fn der_kopf_nennt_den_drop_der_fuer_alle_laeuft() {
        let (c, r) = laden_mit_drop();
        let gold = kunde(&c, "gold@x.de", 5);
        sitzung(&c, "g", Some(gold));
        sitzung(&c, "b", None);
        let (g, b) = (wer(&c, "g", &r).unwrap(), wer(&c, "b", &r).unwrap());
        let vorabend = T0 + 6 * 86400 - 23 * 3600;
        // Gold ist schon in Drop 15, der Kopf bleibt bei Drop 14; der Vorzugang steht unter "naechster"
        let sicht = laden(&c, &g, &r, vorabend).unwrap();
        assert_eq!(sicht["drop"]["nr"], 14);
        assert_eq!((sicht["naechster"]["nr"].as_i64(), sicht["naechster"]["offenFuerMich"].as_bool(), sicht["naechster"]["goldOffen"].as_bool()), (Some(15), Some(true), Some(true)));
        let sicht = laden(&c, &b, &r, vorabend).unwrap();
        assert_eq!((sicht["drop"]["nr"].as_i64(), sicht["naechster"]["offenFuerMich"].as_bool()), (Some(14), Some(false)));
    }

    #[test]
    fn reservierung_faellt_weg_wenn_gold_verloren_geht() {
        let (c, r) = laden_mit_drop();
        let k = kunde(&c, "gold@x.de", 5);
        sitzung(&c, "g", Some(k));
        let g = wer(&c, "g", &r).unwrap();
        reserviere(&c, &g, Some("tasche"), &r, T0).unwrap();
        // noch Gold: nichts ändert sich
        pruefe_halt_kunde(&c, k, T0 + 10).unwrap();
        assert_eq!(c.query_row("SELECT halt_kunde FROM teile WHERE kennung = 'tasche'", [], |z| z.get::<_, Option<i64>>(0)).unwrap(), Some(k));
        // der Owner nimmt angerechnete Käufe zurück: unter Gold, die Reservierung ist frei
        c.execute("UPDATE kunden SET gutschrift = 2 WHERE id = ?1", params![k]).unwrap();
        pruefe_halt_kunde(&c, k, T0 + 20).unwrap();
        assert_eq!(c.query_row("SELECT halt_kunde FROM teile WHERE kennung = 'tasche'", [], |z| z.get::<_, Option<i64>>(0)).unwrap(), None);
        sitzung(&c, "x", None);
        let x = wer(&c, "x", &r).unwrap();
        in_tasche(&c, &x, "tasche", &r, T0 + 30).unwrap();
    }

    #[test]
    fn bestellnummern_kommen_nie_doppelt() {
        let (c, r) = laden_mit_drop();
        sitzung(&c, "a", None);
        let a = wer(&c, "a", &r).unwrap();
        in_tasche(&c, &a, "jacke", &r, T0).unwrap();
        let eins = bestelle(&c, &a, &adresse("a@x.de"), "test", true, &r, T0).unwrap();
        // Testbestellung wird gelöscht (wie beim Aufräumen im Dashboard), danach kommt eine neue
        c.execute("UPDATE teile SET bestellung_id = NULL", []).unwrap();
        c.execute("DELETE FROM posten", []).unwrap();
        c.execute("DELETE FROM bestellungen", []).unwrap();
        in_tasche(&c, &a, "jacke", &r, T0 + 10).unwrap();
        let zwei = bestelle(&c, &a, &adresse("a@x.de"), "test", true, &r, T0 + 10).unwrap();
        assert_ne!(eins.nr, zwei.nr);
    }

    #[test]
    fn rueckgabe_geht_nach_dem_versand_und_nur_in_der_frist() {
        let (c, r) = laden_mit_drop();
        let k = kunde(&c, "ada@x.de", 1);
        sitzung(&c, "a", Some(k));
        let a = wer(&c, "a", &r).unwrap();
        in_tasche(&c, &a, "jacke", &r, T0).unwrap();
        let b = bestelle(&c, &a, &adresse("ada@x.de"), "test", true, &r, T0).unwrap();
        bezahle(&c, b.id, "test", &r, None, T0 + 60).unwrap();
        assert_eq!(kaeufe_von(&c, k).unwrap(), 2);
        // vor dem Versand geht es nicht
        assert_eq!(melde_rueckgabe(&c, k, &b.nr, "", None, T0 + 120).unwrap_err().status, 409);
        c.execute("UPDATE bestellungen SET status = 'versendet', versendet = ?1 WHERE id = ?2", params![T0 + 86400, b.id]).unwrap();
        // eine fremde Bestellung lässt sich nicht zurückgeben
        assert_eq!(melde_rueckgabe(&c, k + 99, &b.nr, "", None, T0 + 2 * 86400).unwrap_err().status, 404);
        // nach der Frist (14 Tage plus zwei Tage Laufzeit, weil kein Zustellvermerk da ist) ist Schluss
        assert_eq!(melde_rueckgabe(&c, k, &b.nr, "", None, T0 + 18 * 86400).unwrap_err().status, 409);
        melde_rueckgabe(&c, k, &b.nr, "passt nicht", None, T0 + 5 * 86400).unwrap();
        let status: String = c.query_row("SELECT status FROM bestellungen WHERE id = ?1", params![b.id], |z| z.get(0)).unwrap();
        assert_eq!(status, "rueckgabe");
        // der Kauf zählt, bis erstattet ist
        assert_eq!(kaeufe_von(&c, k).unwrap(), 2);
        c.execute("UPDATE bestellungen SET status = 'erstattet' WHERE id = ?1", params![b.id]).unwrap();
        assert_eq!(kaeufe_von(&c, k).unwrap(), 1);
        assert_eq!(rueckgabe_bis(Some(100), Some(1000)), Some(1000 + 14 * 86400));
    }

    #[test]
    fn eine_reservierung_pro_drop() {
        let (c, r) = laden_mit_drop();
        let gold = kunde(&c, "gold@x.de", 5);
        let silber = kunde(&c, "silber@x.de", 2);
        sitzung(&c, "g", Some(gold));
        sitzung(&c, "s", Some(silber));
        sitzung(&c, "x", None);
        let (g, s, x) = (wer(&c, "g", &r).unwrap(), wer(&c, "s", &r).unwrap(), wer(&c, "x", &r).unwrap());
        assert_eq!(reserviere(&c, &s, Some("jacke"), &r, T0).unwrap_err().status, 403);
        assert_eq!(reserviere(&c, &x, Some("jacke"), &r, T0).unwrap_err().status, 401);
        reserviere(&c, &g, Some("jacke"), &r, T0).unwrap();
        // andere kommen nicht mehr heran
        assert_eq!(in_tasche(&c, &x, "jacke", &r, T0 + 10).unwrap_err().status, 409);
        // umlegen gibt das erste Teil frei, die Frist bleibt die alte
        reserviere(&c, &g, Some("tasche"), &r, T0 + 3600).unwrap();
        in_tasche(&c, &x, "jacke", &r, T0 + 3700).unwrap();
        let bis: i64 = c.query_row("SELECT halt_bis FROM teile WHERE kennung = 'tasche'", [], |z| z.get(0)).unwrap();
        assert_eq!(bis, T0 + 24 * 3600);
        // nach Ablauf ist die Reservierung dieses Drops aufgebraucht
        assert_eq!(reserviere(&c, &g, Some("weste"), &r, T0 + 24 * 3600 + 5).unwrap_err().status, 409);
        let sicht = laden(&c, &g, &r, T0 + 24 * 3600 + 6).unwrap();
        assert_eq!(sicht["ich"]["reservVerbraucht"], json!([14]));
    }

    #[test]
    fn bestellung_zaehlt_erst_nach_zahlung_und_hebt_den_rang() {
        let (c, r) = laden_mit_drop();
        let k = kunde(&c, "ada@x.de", 1);
        sitzung(&c, "a", Some(k));
        let a = wer(&c, "a", &r).unwrap();
        assert_eq!(a.stufe, 0);
        in_tasche(&c, &a, "jacke", &r, T0).unwrap();
        in_tasche(&c, &a, "weste", &r, T0).unwrap();
        let b = bestelle(&c, &a, &adresse("egal@x.de"), "test", true, &r, T0 + 60).unwrap();
        // Bronze zahlt voll, ab 150 € ist der Versand frei
        assert_eq!(b.summe, 34900 + 9999);
        assert_eq!(wer(&c, "a", &r).unwrap().kaeufe, 1);
        let z = bezahle(&c, b.id, "test", &r, None, T0 + 120).unwrap();
        assert_eq!((z.neu, z.kaeufe, z.stufe_vorher, z.stufe), (true, 2, 0, 1));
        // zweite Meldung derselben Zahlung bucht nicht noch einmal
        let z2 = bezahle(&c, b.id, "test", &r, None, T0 + 130).unwrap();
        assert_eq!((z2.neu, z2.kaeufe), (false, 2));
        let a = wer(&c, "a", &r).unwrap();
        assert_eq!((a.kaeufe, a.stufe), (2, 1));
        // jetzt Silber: 10 % auf das nächste Teil, unter 150 € kommt Versand dazu
        in_tasche(&c, &a, "tasche", &r, T0 + 200).unwrap();
        let b2 = bestelle(&c, &a, &adresse("egal@x.de"), "test", true, &r, T0 + 210).unwrap();
        assert_eq!(b2.summe, 67410);
        let verkauft: i64 = c.query_row("SELECT COUNT(*) FROM teile WHERE status = 'verkauft'", [], |z| z.get(0)).unwrap();
        assert_eq!(verkauft, 2);
        let post: i64 = c.query_row("SELECT COUNT(*) FROM post WHERE art = 'bestellung'", [], |z| z.get(0)).unwrap();
        assert_eq!(post, 1);
    }

    #[test]
    fn ohne_anmeldung_kein_nachlass_aber_der_kauf_zaehlt() {
        let (c, r) = laden_mit_drop();
        let k = kunde(&c, "gold@x.de", 7);
        sitzung(&c, "gast", None);
        let gast = wer(&c, "gast", &r).unwrap();
        in_tasche(&c, &gast, "weste", &r, T0).unwrap();
        let b = bestelle(&c, &gast, &adresse("Gold@X.de"), "test", true, &r, T0 + 5).unwrap();
        assert_eq!(b.summe, 9999 + 490);
        bezahle(&c, b.id, "test", &r, None, T0 + 10).unwrap();
        assert_eq!(kaeufe_von(&c, k).unwrap(), 8);
    }

    #[test]
    fn offene_bestellung_verfaellt_und_gibt_das_teil_frei() {
        let (c, r) = laden_mit_drop();
        sitzung(&c, "a", None);
        sitzung(&c, "b", None);
        let (a, b) = (wer(&c, "a", &r).unwrap(), wer(&c, "b", &r).unwrap());
        in_tasche(&c, &a, "jacke", &r, T0).unwrap();
        let best = bestelle(&c, &a, &adresse("a@x.de"), "test", true, &r, T0 + 10).unwrap();
        assert_eq!(in_tasche(&c, &b, "jacke", &r, T0 + 20).unwrap_err().status, 409);
        let spaeter = T0 + 10 + 30 * 60 + 1;
        in_tasche(&c, &b, "jacke", &r, spaeter).unwrap();
        let best_b = bestelle(&c, &b, &adresse("b@x.de"), "test", true, &r, spaeter + 5).unwrap();
        bezahle(&c, best_b.id, "test", &r, None, spaeter + 10).unwrap();
        // die verspätete Zahlung von a darf das Teil nicht zweimal verkaufen
        assert_eq!(bezahle(&c, best.id, "spaet", &r, Some("owner@x.de"), spaeter + 20).unwrap_err().status, 409);
        let status: String = c.query_row("SELECT status FROM bestellungen WHERE id = ?1", params![best.id], |z| z.get(0)).unwrap();
        assert_eq!(status, "klaerung");
    }

    #[test]
    fn abbrechen_legt_die_teile_zurueck_in_die_tasche() {
        let (c, r) = laden_mit_drop();
        sitzung(&c, "a", None);
        let a = wer(&c, "a", &r).unwrap();
        in_tasche(&c, &a, "jacke", &r, T0).unwrap();
        let b = bestelle(&c, &a, &adresse("a@x.de"), "test", true, &r, T0 + 10).unwrap();
        assert_eq!(laden(&c, &a, &r, T0 + 11).unwrap()["tasche"].as_array().unwrap().len(), 0);
        brich_ab(&c, &a, &b.nr, &r, T0 + 20).unwrap();
        let sicht = laden(&c, &a, &r, T0 + 21).unwrap();
        assert_eq!(sicht["tasche"][0]["lage"], "tasche");
    }

    #[test]
    fn adresse_wird_geprueft() {
        assert!(mail_gueltig("a@b.de"));
        for falsch in ["", "a", "a@b", "a b@c.de", "@b.de", "a@.de", "a@b.d"] {
            assert!(!mail_gueltig(falsch), "{falsch}");
        }
        let mut a = adresse("a@b.de");
        a.plz = "2124".into();
        assert_eq!(pruefe_adresse(&a).unwrap_err().mehr["feld"], "plz");
    }
}
