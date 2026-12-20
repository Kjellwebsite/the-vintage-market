//! Demodaten für das Dashboard: drei vergangene Drops mit Verkäufen, Kunden in allen Rängen, Besuche, Alarm-Liste.
//! Alles ist mit `demo = 1` markiert und lässt sich im Dashboard mit einem Klick entfernen. Echte Daten bleiben unberührt.
use rusqlite::{Connection, params};

/// Kleiner Zufallsgenerator mit festem Startwert, damit die Demo jedes Mal gleich aussieht.
struct Wuerfel(u64);
impl Wuerfel {
    fn naechste(&mut self) -> u64 {
        self.0 = self.0.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407);
        self.0 >> 33
    }
    fn bis(&mut self, n: u64) -> u64 {
        self.naechste() % n.max(1)
    }
}

const MARKEN: &[&str] = &["Stone Island", "C.P. Company", "Prada", "Gucci", "Fendi", "Blauer USA", "Moncler", "Burberry", "Louis Vuitton"];
const ARTEN: &[(&str, &str, i64, i64)] = &[("Jacke", "Jacken", 16900, 42900), ("Kapuzenjacke", "Jacken", 14900, 34900), ("Daunenweste", "Westen", 11900, 25900), ("Overshirt", "Jacken", 9900, 21900), ("Umhängetasche", "Taschen", 12900, 58900), ("Strickpullover", "Jacken", 8900, 18900)];
const GROESSEN: &[&str] = &["S", "M", "M", "L", "L", "XL"];

pub fn fuelle(c: &Connection, jetzt: i64) -> rusqlite::Result<()> {
    let schon: i64 = c.query_row("SELECT COUNT(*) FROM drops WHERE demo = 1", [], |z| z.get(0))?;
    if schon > 0 {
        return Ok(());
    }
    let (laufend_nr, laufend_start): (i64, i64) = c.query_row("SELECT nr, start FROM drops WHERE start <= ?1 ORDER BY start DESC LIMIT 1", params![jetzt], |z| Ok((z.get(0)?, z.get(1)?)))?;
    let mut w = Wuerfel(20261208);
    let tx = c.unchecked_transaction()?;

    // 18 Kunden: neun mit einem Kauf, sechs auf dem Weg, drei Stammkunden
    let plan: [i64; 18] = [1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 3, 3, 4, 4, 5, 6, 7];
    let mut kunden: Vec<(i64, i64)> = vec![];
    for (i, kaeufe) in plan.iter().enumerate() {
        tx.execute("INSERT INTO kunden (mail, name, angelegt, demo) VALUES (?1, ?2, ?3, 1)", params![format!("demo{:02}@tvm.test", i + 1), format!("Demo-Kunde {:02}", i + 1), laufend_start - 30 * 86400])?;
        kunden.push((tx.last_insert_rowid(), *kaeufe));
    }
    // Bestellungen auf drei Drops verteilen: Wer öfter kauft, kauft in mehreren Drops
    let mut offene: Vec<(i64, usize)> = vec![]; // (Kunde, Drop-Index)
    for (k, kaeufe) in &kunden {
        for n in 0..*kaeufe {
            offene.push((*k, ((n as u64 + w.bis(3)) % 3) as usize));
        }
    }
    for d in 0..3usize {
        let nr = laufend_nr - 3 + d as i64;
        if nr < 1 {
            continue;
        }
        let start = laufend_start - (3 - d as i64) * 7 * 86400;
        tx.execute("INSERT INTO drops (nr, titel, start, alarm_gesendet, demo) VALUES (?1, '', ?2, ?3, 1)", params![nr, start, start - 900])?;
        let drop_id = tx.last_insert_rowid();
        let bestellungen: Vec<i64> = offene.iter().filter(|(_, wo)| *wo == d).map(|(k, _)| *k).collect();
        let teile = bestellungen.len() + 3 + w.bis(3) as usize;
        let mut frei: Vec<(i64, String, String, i64)> = vec![];
        for i in 0..teile {
            let marke = MARKEN[w.bis(MARKEN.len() as u64) as usize];
            let art = ARTEN[w.bis(ARTEN.len() as u64) as usize];
            let preis = (art.2 + w.bis(((art.3 - art.2) / 1000) as u64 + 1) as i64 * 1000) / 1000 * 1000 - 100;
            let groesse = if art.1 == "Taschen" { "ONE" } else { GROESSEN[w.bis(GROESSEN.len() as u64) as usize] };
            tx.execute(
                "INSERT INTO teile (kennung, drop_id, marke, name, preis, groesse, kat, zustand, status, reihenfolge, aufrufe, angelegt, demo, einkauf) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 'frei', ?9, ?10, ?11, 1, ?12)",
                params![format!("demo-{nr}-{i}"), drop_id, marke, art.0, preis, groesse, art.1, 8 + w.bis(2) as i64, i as i64, 20 + w.bis(140) as i64, start - 86400, preis * (42 + w.bis(20) as i64) / 100 / 100 * 100],
            )?;
            frei.push((tx.last_insert_rowid(), marke.to_string(), art.0.to_string(), preis));
        }
        // Die meisten Käufe fallen in die ersten Stunden nach dem Start
        for kunde in bestellungen {
            let (teil, marke, name, preis) = frei.remove(w.bis(frei.len() as u64) as usize);
            let vorher: i64 = tx.query_row("SELECT COUNT(*) FROM bestellungen WHERE kunde_id = ?1", params![kunde], |z| z.get(0))?;
            let stufe = if vorher >= 5 { 2 } else if vorher >= 2 { 1 } else { 0 };
            let wann = if stufe == 2 { start - 86400 + w.bis(20 * 3600) as i64 } else if w.bis(10) < 7 { start + w.bis(4 * 3600) as i64 } else { start + w.bis(5 * 86400) as i64 };
            let bezahlt_preis = if stufe > 0 { (preis * 90 + 50) / 100 } else { preis };
            let versand = if bezahlt_preis >= 15000 { 0 } else { 490 };
            tx.execute(
                "INSERT INTO bestellungen (nr, schluessel, kunde_id, status, mail, name, strasse, plz, ort, land, zwischensumme, rabatt, versand, summe, stufe, zahlung, sendung, angelegt, bezahlt, versendet, frist, test, demo)
                 VALUES ('', 'demo', ?1, 'versendet', (SELECT mail FROM kunden WHERE id = ?1), (SELECT name FROM kunden WHERE id = ?1), 'Musterweg 1', '20095', 'Hamburg', 'DE', ?2, ?3, ?4, ?5, ?6, 'test', '', ?7, ?7, ?8, ?7, 1, 1)",
                params![kunde, preis, preis - bezahlt_preis, versand, bezahlt_preis + versand, stufe, wann, wann + 86400 + w.bis(86400) as i64],
            )?;
            let id = tx.last_insert_rowid();
            tx.execute("UPDATE bestellungen SET nr = ?1 WHERE id = ?2", params![format!("TVM-{}", 10000 + crate::db::naechste_nummer(&tx)?), id])?;
            // Was länger als drei Tage unterwegs ist, gilt als zugestellt; hin und wieder kommt eine Rückgabe
            let (raus, sendung): (i64, String) = tx.query_row("SELECT versendet, printf('0034%012d', ?2) FROM bestellungen WHERE id = ?1", params![id, 430000000 + w.bis(99999999) as i64], |z| Ok((z.get(0)?, z.get(1)?)))?;
            tx.execute("UPDATE bestellungen SET sendung = ?1 WHERE id = ?2", params![sendung, id])?;
            if raus + 3 * 86400 < jetzt {
                tx.execute("UPDATE bestellungen SET status = 'zugestellt', zugestellt = ?1 WHERE id = ?2", params![raus + 86400 + w.bis(86400) as i64, id])?;
            }
            tx.execute("INSERT INTO posten (bestellung_id, teil_id, marke, name, preis, bezahlt_preis) VALUES (?1, ?2, ?3, ?4, ?5, ?6)", params![id, teil, marke, name, preis, bezahlt_preis])?;
            tx.execute("UPDATE teile SET status = 'verkauft', bestellung_id = ?1 WHERE id = ?2", params![id, teil])?;
        }
    }
    // Damit jeder Stand vorkommt: die zwei jüngsten Pakete sind noch unterwegs, für eines davor ist eine Rückgabe angemeldet
    tx.execute("UPDATE bestellungen SET status = 'versendet', zugestellt = NULL WHERE demo = 1 AND id IN (SELECT id FROM bestellungen WHERE demo = 1 ORDER BY versendet DESC LIMIT 2)", [])?;
    tx.execute(
        "UPDATE bestellungen SET status = 'rueckgabe', rueckgabe = ?1, rueckgabe_grund = 'Sitzt an den Schultern zu eng.' WHERE demo = 1 AND id IN (SELECT id FROM bestellungen WHERE demo = 1 AND status = 'zugestellt' ORDER BY versendet DESC LIMIT 1)",
        params![jetzt - 6 * 3600],
    )?;
    // Besuche: ruhige Tage, Spitzen am Freitag und Donnerstag
    for tag in 1..=28i64 {
        let t = jetzt - tag * 86400;
        let wochentag: i64 = tx.query_row("SELECT CAST(strftime('%w', ?1, 'unixepoch', 'localtime') AS INTEGER)", params![t], |z| z.get(0))?;
        let zahl = match wochentag {
            5 => 260 + w.bis(160) as i64,
            4 | 6 => 110 + w.bis(70) as i64,
            _ => 38 + w.bis(46) as i64,
        };
        tx.execute("INSERT INTO besuche (tag, zahl, demo) VALUES (date(?1, 'unixepoch', 'localtime'), ?2, 1) ON CONFLICT(tag) DO UPDATE SET zahl = zahl + ?2, demo = 1", params![t, zahl])?;
    }
    // Alarm-Liste
    for i in 0..64 {
        tx.execute("INSERT OR IGNORE INTO alarm (mail, schluessel, bestaetigt, angelegt, demo) VALUES (?1, ?2, ?3, ?4, 1)", params![format!("alarm{:02}@tvm.test", i + 1), format!("demo{i}"), (w.bis(10) < 8) as i64, jetzt - w.bis(28 * 86400) as i64])?;
    }
    tx.commit()
}

pub fn entferne(c: &Connection) -> rusqlite::Result<()> {
    let tx = c.unchecked_transaction()?;
    tx.execute("DELETE FROM posten WHERE bestellung_id IN (SELECT id FROM bestellungen WHERE demo = 1)", [])?;
    tx.execute("DELETE FROM bestellungen WHERE demo = 1", [])?;
    tx.execute("DELETE FROM teile WHERE demo = 1", [])?;
    tx.execute("DELETE FROM drops WHERE demo = 1", [])?;
    tx.execute("DELETE FROM kunden WHERE demo = 1 AND mail LIKE 'demo%@tvm.test'", [])?;
    tx.execute("DELETE FROM alarm WHERE demo = 1", [])?;
    tx.execute("DELETE FROM besuche WHERE demo = 1", [])?;
    tx.commit()
}

#[cfg(test)]
mod pruefung {
    use super::*;
    use crate::db;

    #[test]
    fn demo_legt_an_und_entfernt_ohne_echte_daten_zu_beruehren() {
        let c = db::im_speicher();
        let jetzt = 1_800_000_000;
        c.execute("INSERT INTO drops (nr, start) VALUES (14, ?1)", params![jetzt - 86400]).unwrap();
        c.execute("INSERT INTO teile (kennung, drop_id, marke, name, preis, groesse, kat, zustand, angelegt) VALUES ('echt', 1, 'Prada', 'Jacke', 34900, 'M', 'Jacken', 9, 0)", []).unwrap();
        fuelle(&c, jetzt).unwrap();
        let zahl = |sql: &str| -> i64 { c.query_row(sql, [], |z| z.get(0)).unwrap() };
        assert_eq!(zahl("SELECT COUNT(*) FROM drops WHERE demo = 1"), 3);
        assert_eq!(zahl("SELECT COUNT(*) FROM bestellungen"), 45);
        assert_eq!(zahl("SELECT COUNT(*) FROM teile WHERE status = 'verkauft'"), 45);
        // jede Demo-Bestellung hat genau einen Posten und die Summe stimmt
        assert_eq!(zahl("SELECT COUNT(*) FROM bestellungen b WHERE summe != (SELECT SUM(bezahlt_preis) FROM posten p WHERE p.bestellung_id = b.id) + versand"), 0);
        fuelle(&c, jetzt).unwrap(); // zweiter Aufruf legt nichts doppelt an
        assert_eq!(zahl("SELECT COUNT(*) FROM bestellungen"), 45);
        entferne(&c).unwrap();
        assert_eq!(zahl("SELECT COUNT(*) FROM drops"), 1);
        assert_eq!(zahl("SELECT COUNT(*) FROM teile"), 1);
        assert_eq!(zahl("SELECT (SELECT COUNT(*) FROM bestellungen) + (SELECT COUNT(*) FROM kunden) + (SELECT COUNT(*) FROM alarm) + (SELECT COUNT(*) FROM besuche)"), 0);
    }
}
