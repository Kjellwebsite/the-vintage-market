//! Schnittstellen des Ladens: Sicht auf Drop und Teile, Tasche, Reservierung, Alarm, Anmeldung per Mail-Code, Kasse.
use crate::kern::{self, Adresse, Erg, Fehler, Regeln, Wer, zufall};
use crate::{App, jetzt, post, stripe};
use axum::extract::{ConnectInfo, Query, State};
use axum::http::{HeaderMap, HeaderValue, StatusCode, header};
use axum::response::{IntoResponse, Redirect, Response};
use axum::Json;
use rusqlite::{Connection, OptionalExtension, params};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::net::SocketAddr;
use subtle::ConstantTimeEq;

impl IntoResponse for Fehler {
    fn into_response(self) -> Response {
        let mut v = json!({ "fehler": self.text });
        if let (Some(ziel), Some(mehr)) = (v.as_object_mut(), self.mehr.as_object()) {
            for (k, w) in mehr {
                ziel.insert(k.clone(), w.clone());
            }
        }
        (StatusCode::from_u16(self.status).unwrap_or(StatusCode::INTERNAL_SERVER_ERROR), Json(v)).into_response()
    }
}

pub fn keks(h: &HeaderMap, name: &str) -> Option<String> {
    h.get(header::COOKIE)?.to_str().ok()?.split(';').filter_map(|t| t.trim().split_once('=')).find(|(k, _)| *k == name).map(|(_, v)| v.to_string())
}

fn setz_keks(app: &App, id: &str) -> String {
    format!("tvm={id}; Path=/; Max-Age=15552000; HttpOnly; SameSite=Lax{}", if app.k.sicher { "; Secure" } else { "" })
}

pub fn gleich(a: &str, b: &str) -> bool {
    let (x, y) = (Sha256::digest(a.as_bytes()), Sha256::digest(b.as_bytes()));
    x.ct_eq(&y).into()
}

pub struct Anfrage {
    pub w: Wer,
    pub r: Regeln,
    pub keks: Option<String>,
}

/// Sitzung aus dem Cookie holen oder neu anlegen. Eine neue Sitzung zählt als Besuch.
pub fn beginne(app: &App, db: &Connection, h: &HeaderMap, t: i64) -> Erg<Anfrage> {
    let r = Regeln::lies(db)?;
    let bekannt = match keks(h, "tvm") {
        Some(id) if id.len() == 48 && db.query_row("SELECT COUNT(*) FROM sitzungen WHERE id = ?1 AND owner = 0", params![id], |z| z.get::<_, i64>(0))? == 1 => Some(id),
        _ => None,
    };
    let (id, neu) = match bekannt {
        Some(id) => {
            db.execute("UPDATE sitzungen SET gesehen = ?1 WHERE id = ?2 AND gesehen < ?1 - 600", params![t, id])?;
            (id, None)
        }
        None => {
            let id = zufall(24);
            db.execute("INSERT INTO sitzungen (id, angelegt, gesehen) VALUES (?1, ?2, ?2)", params![id, t])?;
            db.execute("INSERT INTO besuche (tag, zahl) VALUES (date(?1, 'unixepoch', 'localtime'), 1) ON CONFLICT(tag) DO UPDATE SET zahl = zahl + 1", params![t])?;
            let k = setz_keks(app, &id);
            (id, Some(k))
        }
    };
    let w = kern::wer(db, &id, &r)?;
    Ok(Anfrage { w, r, keks: neu })
}

fn fertig(v: Value, keks: Option<String>) -> Response {
    let mut a = Json(v).into_response();
    if let Some(k) = keks.and_then(|k| HeaderValue::from_str(&k).ok()) {
        a.headers_mut().append(header::SET_COOKIE, k);
    }
    a
}

/// Frische Sicht nach einer Änderung: Der Browser ersetzt damit seinen ganzen Stand.
fn sicht(app: &App, db: &Connection, a: Anfrage, t: i64) -> Erg<Response> {
    let w = kern::wer(db, &a.w.sitzung, &a.r)?;
    let mut v = kern::laden(db, &w, &a.r, t)?;
    v["zahlung"] = json!(app.zahlung());
    v["entwurf"] = json!(app.k.entwurf);
    v["mailAn"] = json!(app.mail_an());
    v["laender"] = json!(kern::LAENDER.iter().map(|(k, n)| json!([k, n])).collect::<Vec<_>>());
    Ok(fertig(v, a.keks))
}

fn text(v: &Value, feld: &str) -> String {
    v[feld].as_str().unwrap_or("").trim().to_string()
}

fn zu_viel() -> Fehler {
    Fehler::neu(429, "Das waren zu viele Versuche. Warte einen Moment.")
}

pub async fn laden(State(app): State<App>, h: HeaderMap, Query(q): Query<HashMap<String, String>>) -> Result<Response, Fehler> {
    let t = jetzt();
    let db = app.db.lock().unwrap();
    kern::raeume_auf(&db, t)?;
    let a = beginne(&app, &db, &h, t)?;
    if let Some(Some(teil)) = q.get("teil").map(|k| kern::teil_nach_kennung(&db, k).ok().flatten()) {
        if db.execute("INSERT OR IGNORE INTO gesehen (sitzung, teil_id) VALUES (?1, ?2)", params![a.w.sitzung, teil.id])? > 0 {
            db.execute("UPDATE teile SET aufrufe = aufrufe + 1 WHERE id = ?1", params![teil.id])?;
        }
    }
    sicht(&app, &db, a, t)
}

pub async fn tasche_dazu(State(app): State<App>, h: HeaderMap, Json(v): Json<Value>) -> Result<Response, Fehler> {
    let t = jetzt();
    let db = app.db.lock().unwrap();
    let a = beginne(&app, &db, &h, t)?;
    if !app.darf(&format!("tasche:{}", a.w.sitzung), 40, 60) {
        return Err(zu_viel());
    }
    kern::in_tasche(&db, &a.w, &text(&v, "id"), &a.r, t)?;
    sicht(&app, &db, a, t)
}

pub async fn tasche_weg(State(app): State<App>, h: HeaderMap, Json(v): Json<Value>) -> Result<Response, Fehler> {
    let t = jetzt();
    let db = app.db.lock().unwrap();
    let a = beginne(&app, &db, &h, t)?;
    kern::aus_tasche(&db, &a.w, &text(&v, "id"))?;
    sicht(&app, &db, a, t)
}

pub async fn reservieren(State(app): State<App>, h: HeaderMap, Json(v): Json<Value>) -> Result<Response, Fehler> {
    let t = jetzt();
    let db = app.db.lock().unwrap();
    let a = beginne(&app, &db, &h, t)?;
    match v["von"].as_str() {
        Some(von) => kern::hebe_auf(&db, &a.w, von, t)?,
        None => kern::reserviere(&db, &a.w, v["id"].as_str(), &a.r, t)?,
    }
    sicht(&app, &db, a, t)
}

/// Drop-Alarm mit Bestätigung per Mail. Wer mit derselben Adresse angemeldet ist, ist sofort bestätigt.
pub async fn alarm(State(app): State<App>, h: HeaderMap, Json(v): Json<Value>) -> Result<Response, Fehler> {
    let t = jetzt();
    let db = app.db.lock().unwrap();
    let a = beginne(&app, &db, &h, t)?;
    let mail = text(&v, "mail").to_lowercase();
    if !kern::mail_gueltig(&mail) {
        return Err(Fehler::neu(400, "Die Adresse stimmt so nicht. Schau noch mal drüber."));
    }
    if !app.darf(&format!("alarm:{}", a.w.sitzung), 6, 3600) {
        return Err(zu_viel());
    }
    let eigene = !a.w.entwurf && a.w.mail.as_deref() == Some(mail.as_str());
    let vorhanden: Option<(String, i64)> = db.query_row("SELECT schluessel, bestaetigt FROM alarm WHERE mail = ?1", params![mail], |z| Ok((z.get(0)?, z.get(1)?))).optional()?;
    let (schluessel, bestaetigt) = match vorhanden {
        Some((s, b)) => (s, b == 1),
        None => {
            let s = zufall(16);
            db.execute("INSERT INTO alarm (mail, schluessel, bestaetigt, angelegt) VALUES (?1, ?2, ?3, ?4)", params![mail, s, eigene as i64, t])?;
            (s, eigene)
        }
    };
    let mut antwort = json!({ "ok": true, "bestaetigt": bestaetigt || eigene });
    if eigene && !bestaetigt {
        db.execute("UPDATE alarm SET bestaetigt = 1 WHERE mail = ?1", params![mail])?;
    } else if !bestaetigt {
        let link = format!("{}/api/alarm/ja?t={schluessel}", app.k.basis_url);
        post::lege(&db, &mail, "Bitte bestätige deinen Drop-Alarm", &format!("Ein Klick, dann bekommst du vor jedem Drop eine Mail:\n\n{link}\n\nWenn du das nicht warst, musst du nichts tun.\n\nThe Vintage Market"), "alarm", t)?;
        if app.k.entwurf && !app.mail_an() {
            antwort["entwurfLink"] = json!(link);
        }
    }
    Ok(fertig(antwort, a.keks))
}

pub async fn alarm_ja(State(app): State<App>, Query(q): Query<HashMap<String, String>>) -> Redirect {
    let n = app.db.lock().unwrap().execute("UPDATE alarm SET bestaetigt = 1 WHERE schluessel = ?1", params![q.get("t").cloned().unwrap_or_default()]).unwrap_or(0);
    Redirect::to(if n > 0 { "/?alarm=ja#alarm" } else { "/?alarm=unbekannt#alarm" })
}

pub async fn alarm_ab(State(app): State<App>, Query(q): Query<HashMap<String, String>>) -> Redirect {
    let _ = app.db.lock().unwrap().execute("DELETE FROM alarm WHERE schluessel = ?1", params![q.get("t").cloned().unwrap_or_default()]);
    Redirect::to("/?alarm=ab#alarm")
}

/// Nur im Entwurf: Käufe von Hand setzen, um die Ränge vorzuführen. Dafür bekommt die Sitzung einen Vorführ-Kunden.
pub async fn entwurf(State(app): State<App>, h: HeaderMap, Json(v): Json<Value>) -> Result<Response, Fehler> {
    if !app.k.entwurf {
        return Err(Fehler::neu(404, "Gibt es hier nicht."));
    }
    let t = jetzt();
    let db = app.db.lock().unwrap();
    let a = beginne(&app, &db, &h, t)?;
    match v["kaeufe"].as_i64() {
        Some(n) => {
            if a.w.kunde.is_none() {
                db.execute("INSERT INTO kunden (mail, name, angelegt, demo) VALUES (?1, 'Vorführung', ?2, 1)", params![format!("vorfuehrung-{}@tvm.test", zufall(4)), t])?;
                db.execute("UPDATE sitzungen SET kunde_id = ?1 WHERE id = ?2", params![db.last_insert_rowid(), a.w.sitzung])?;
            }
            db.execute("UPDATE sitzungen SET entwurf_kaeufe = ?1 WHERE id = ?2", params![n.clamp(0, 99), a.w.sitzung])?;
        }
        None => {
            if let (Some(k), true) = (a.w.kunde, a.w.entwurf) {
                db.execute("UPDATE teile SET halt_kunde = NULL, halt_bis = NULL WHERE halt_kunde = ?1", params![k])?;
                db.execute("DELETE FROM reservierungen WHERE kunde_id = ?1", params![k])?;
                let echt: i64 = db.query_row("SELECT demo FROM kunden WHERE id = ?1", params![k], |z| z.get(0))?;
                if echt == 1 {
                    db.execute("UPDATE sitzungen SET kunde_id = NULL WHERE id = ?1", params![a.w.sitzung])?;
                }
            }
            db.execute("UPDATE sitzungen SET entwurf_kaeufe = NULL WHERE id = ?1", params![a.w.sitzung])?;
        }
    }
    sicht(&app, &db, a, t)
}

fn bestellung_json(db: &Connection, id: i64) -> rusqlite::Result<Value> {
    let mut st = db.prepare("SELECT p.marke, p.name, p.preis, p.bezahlt_preis, t.bild_klein, t.kennung, t.groesse, t.bild FROM posten p JOIN teile t ON t.id = p.teil_id WHERE p.bestellung_id = ?1")?;
    let posten: Vec<Value> = st
        .query_map(params![id], |z| Ok(json!({ "marke": z.get::<_, String>(0)?, "name": z.get::<_, String>(1)?, "preis": z.get::<_, i64>(2)?, "bezahlt": z.get::<_, i64>(3)?, "bild": z.get::<_, String>(4)?, "id": z.get::<_, String>(5)?, "groesse": z.get::<_, String>(6)?, "bildGross": z.get::<_, String>(7)? })))?
        .collect::<Result<_, _>>()?;
    db.query_row(
        "SELECT nr, status, name, strasse, plz, ort, land, zwischensumme, rabatt, versand, summe, stufe, zahlung, sendung, angelegt, bezahlt, versendet, frist, test, mail, schluessel, zugestellt, rueckgabe, erstattet FROM bestellungen WHERE id = ?1",
        params![id],
        |z| {
            Ok(json!({
                "nr": z.get::<_, String>(0)?, "status": z.get::<_, String>(1)?, "name": z.get::<_, String>(2)?, "strasse": z.get::<_, String>(3)?, "plz": z.get::<_, String>(4)?, "ort": z.get::<_, String>(5)?, "land": z.get::<_, String>(6)?,
                "zwischensumme": z.get::<_, i64>(7)?, "rabatt": z.get::<_, i64>(8)?, "versand": z.get::<_, i64>(9)?, "summe": z.get::<_, i64>(10)?, "stufe": z.get::<_, i64>(11)?, "zahlung": z.get::<_, String>(12)?,
                "sendung": z.get::<_, String>(13)?, "angelegt": z.get::<_, i64>(14)?, "bezahlt": z.get::<_, Option<i64>>(15)?, "versendet": z.get::<_, Option<i64>>(16)?, "frist": z.get::<_, i64>(17)?,
                "test": z.get::<_, i64>(18)? == 1, "mail": z.get::<_, String>(19)?, "k": z.get::<_, String>(20)?, "posten": posten,
                "zugestellt": z.get::<_, Option<i64>>(21)?, "rueckgabe": z.get::<_, Option<i64>>(22)?, "erstattet": z.get::<_, Option<i64>>(23)?,
                "rueckgabeBis": kern::rueckgabe_bis(z.get(16)?, z.get(21)?),
            }))
        },
    )
}

pub async fn konto(State(app): State<App>, h: HeaderMap) -> Result<Response, Fehler> {
    let t = jetzt();
    let db = app.db.lock().unwrap();
    let a = beginne(&app, &db, &h, t)?;
    let (Some(k), false) = (a.w.kunde, a.w.entwurf) else {
        return Ok(fertig(json!({ "angemeldet": false }), a.keks));
    };
    let mut st = db.prepare("SELECT id FROM bestellungen WHERE kunde_id = ?1 AND status IN ('bezahlt', 'versendet', 'zugestellt', 'rueckgabe', 'erstattet', 'storniert', 'klaerung') ORDER BY id DESC")?;
    let ids: Vec<i64> = st.query_map(params![k], |z| z.get(0))?.collect::<Result<_, _>>()?;
    let bestellungen: Vec<Value> = ids.iter().map(|id| bestellung_json(&db, *id)).collect::<Result<_, _>>()?;
    let alarm: bool = db.query_row("SELECT COUNT(*) FROM alarm WHERE mail = ?1 AND bestaetigt = 1", params![a.w.mail], |z| z.get::<_, i64>(0))? > 0;
    let angerechnet: i64 = db.query_row("SELECT gutschrift FROM kunden WHERE id = ?1", params![k], |z| z.get(0))?;
    Ok(fertig(json!({ "angemeldet": true, "mail": a.w.mail, "name": a.w.name, "kaeufe": a.w.kaeufe, "angerechnet": angerechnet, "stufe": a.w.stufe, "bestellungen": bestellungen, "alarm": alarm, "regeln": a.r.json() }), a.keks))
}

/// Rückgabe anmelden: nur für die eigene Bestellung, nach dem Versand und innerhalb der Frist.
pub async fn konto_rueckgabe(State(app): State<App>, h: HeaderMap, Json(v): Json<Value>) -> Result<Response, Fehler> {
    let t = jetzt();
    let db = app.db.lock().unwrap();
    let a = beginne(&app, &db, &h, t)?;
    let (Some(k), false) = (a.w.kunde, a.w.entwurf) else {
        return Err(Fehler::neu(401, "Melde dich an, dann kannst du die Rückgabe anmelden."));
    };
    if !app.darf(&format!("rueckgabe:{k}"), 10, 3600) {
        return Err(zu_viel());
    }
    kern::melde_rueckgabe(&db, k, &text(&v, "nr"), &text(&v, "grund"), app.k.owner_mail.as_deref(), t)?;
    Ok(fertig(json!({ "ok": true }), a.keks))
}

fn code_hash(mail: &str, code: &str) -> String {
    hex::encode(Sha256::digest(format!("{mail}:{code}").as_bytes()))
}

/// Schickt einen sechsstelligen Code an die Adresse. Im Entwurf ohne Mail-Dienst kommt er in der Antwort mit.
pub async fn konto_code(State(app): State<App>, h: HeaderMap, ConnectInfo(von): ConnectInfo<SocketAddr>, Json(v): Json<Value>) -> Result<Response, Fehler> {
    let t = jetzt();
    let mail = text(&v, "mail").to_lowercase();
    if !kern::mail_gueltig(&mail) {
        return Err(Fehler::neu(400, "Die E-Mail-Adresse stimmt so nicht."));
    }
    let ip = h.get("x-forwarded-for").and_then(|v| v.to_str().ok()).and_then(|v| v.split(',').next()).map(|s| s.trim().to_string()).unwrap_or_else(|| von.ip().to_string());
    if !app.darf(&format!("code:{mail}"), 5, 3600) || !app.darf(&format!("code-ip:{ip}"), 40, 3600) {
        return Err(zu_viel());
    }
    let db = app.db.lock().unwrap();
    let a = beginne(&app, &db, &h, t)?;
    let code = format!("{:06}", kern::zufallszahl(1_000_000));
    db.execute("DELETE FROM codes WHERE mail = ?1", params![mail])?;
    db.execute("INSERT INTO codes (mail, code_hash, bis, angelegt) VALUES (?1, ?2, ?3, ?4)", params![mail, code_hash(&mail, &code), t + 600, t])?;
    post::lege(&db, &mail, &format!("Dein Code für The Vintage Market: {code}"), &format!("Dein Code zum Anmelden: {code}\n\nEr gilt zehn Minuten. Wenn du das nicht warst, musst du nichts tun.\n\nThe Vintage Market"), "code", t)?;
    let mut antwort = json!({ "ok": true });
    if app.k.entwurf && !app.mail_an() {
        antwort["entwurfCode"] = json!(code);
    }
    Ok(fertig(antwort, a.keks))
}

pub async fn konto_anmelden(State(app): State<App>, h: HeaderMap, Json(v): Json<Value>) -> Result<Response, Fehler> {
    let t = jetzt();
    let mail = text(&v, "mail").to_lowercase();
    let code: String = text(&v, "code").chars().filter(|z| z.is_ascii_digit()).collect();
    if !app.darf(&format!("anmelden:{mail}"), 10, 600) {
        return Err(zu_viel());
    }
    let db = app.db.lock().unwrap();
    let a = beginne(&app, &db, &h, t)?;
    let falsch = || Fehler::neu(401, "Der Code stimmt nicht oder ist abgelaufen.");
    let (soll, versuche): (String, i64) = db.query_row("SELECT code_hash, versuche FROM codes WHERE mail = ?1 AND bis > ?2 ORDER BY angelegt DESC LIMIT 1", params![mail, t], |z| Ok((z.get(0)?, z.get(1)?))).optional()?.ok_or_else(falsch)?;
    if versuche >= 5 {
        return Err(Fehler::neu(401, "Zu viele falsche Versuche. Lass dir einen neuen Code schicken."));
    }
    if !gleich(&soll, &code_hash(&mail, &code)) {
        db.execute("UPDATE codes SET versuche = versuche + 1 WHERE mail = ?1", params![mail])?;
        return Err(falsch());
    }
    db.execute("DELETE FROM codes WHERE mail = ?1", params![mail])?;
    db.execute("INSERT OR IGNORE INTO kunden (mail, angelegt) VALUES (?1, ?2)", params![mail, t])?;
    let kunde: i64 = db.query_row("SELECT id FROM kunden WHERE mail = ?1", params![mail], |z| z.get(0))?;
    // Neue Sitzungskennung nach dem Anmelden; Tasche, Sperren und offene Bestellung ziehen mit.
    let neu = zufall(24);
    let tx = db.unchecked_transaction()?;
    tx.execute("UPDATE sitzungen SET id = ?1, kunde_id = ?2, entwurf_kaeufe = NULL, gesehen = ?3 WHERE id = ?4", params![neu, kunde, t, a.w.sitzung])?;
    for tabelle in ["tasche", "gesehen", "bestellungen"] {
        tx.execute(&format!("UPDATE {tabelle} SET sitzung = ?1 WHERE sitzung = ?2"), params![neu, a.w.sitzung])?;
    }
    tx.execute("UPDATE teile SET sperre_sitzung = ?1 WHERE sperre_sitzung = ?2", params![neu, a.w.sitzung])?;
    tx.commit()?;
    let mut a = a;
    a.w.sitzung = neu.clone();
    a.keks = Some(setz_keks(&app, &neu));
    sicht(&app, &db, a, t)
}

pub async fn konto_abmelden(State(app): State<App>, h: HeaderMap) -> Result<Response, Fehler> {
    let t = jetzt();
    let db = app.db.lock().unwrap();
    let a = beginne(&app, &db, &h, t)?;
    db.execute("UPDATE sitzungen SET kunde_id = NULL, entwurf_kaeufe = NULL WHERE id = ?1", params![a.w.sitzung])?;
    sicht(&app, &db, a, t)
}

/// Legt die Bestellung an und nennt den nächsten Schritt: Stripe-Bezahlseite oder (ohne Stripe-Schlüssel) die Testzahlung.
pub async fn kasse(State(app): State<App>, h: HeaderMap, Json(v): Json<Value>) -> Result<Response, Fehler> {
    let t = jetzt();
    let mit_stripe = app.zahlung() == "stripe";
    let (b, keks, sitzung) = {
        let db = app.db.lock().unwrap();
        let a = beginne(&app, &db, &h, t)?;
        if !app.darf(&format!("kasse:{}", a.w.sitzung), 12, 600) {
            return Err(zu_viel());
        }
        let adr = Adresse { mail: text(&v, "mail"), name: text(&v, "name"), strasse: text(&v, "strasse"), plz: text(&v, "plz"), ort: text(&v, "ort"), land: text(&v, "land") };
        let b = kern::bestelle(&db, &a.w, &adr, app.zahlung(), !mit_stripe, &a.r, t)?;
        (b, a.keks, a.w.sitzung.clone())
    };
    let weiter = if mit_stripe {
        match stripe::starte(&app, b.id).await {
            Ok((url, stripe_id)) => {
                app.db.lock().unwrap().execute("UPDATE bestellungen SET zahlung_ref = ?1 WHERE id = ?2", params![stripe_id, b.id])?;
                url
            }
            Err(e) => {
                // Zahlung ließ sich nicht starten: Bestellung zurücknehmen, Teile wieder in die Tasche
                let db = app.db.lock().unwrap();
                let r = Regeln::lies(&db)?;
                let w = kern::wer(&db, &sitzung, &r)?;
                let _ = kern::brich_ab(&db, &w, &b.nr, &r, jetzt());
                return Err(e);
            }
        }
    } else {
        format!("/kasse/?zahlen={}&k={}", b.nr, b.schluessel)
    };
    Ok(fertig(json!({ "nr": b.nr, "k": b.schluessel, "summe": b.summe, "frist": b.frist, "weiter": weiter }), keks))
}

fn finde_bestellung(db: &Connection, nr: &str, k: &str) -> Erg<i64> {
    let gefunden: Option<(i64, String)> = db.query_row("SELECT id, schluessel FROM bestellungen WHERE nr = ?1", params![nr], |z| Ok((z.get(0)?, z.get(1)?))).optional()?;
    match gefunden {
        Some((id, s)) if gleich(&s, k) => Ok(id),
        _ => Err(Fehler::neu(404, "Diese Bestellung gibt es nicht.")),
    }
}

/// Testzahlung: nur ohne Stripe. Bucht die Bestellung, ohne dass Geld fließt.
pub async fn kasse_test(State(app): State<App>, Json(v): Json<Value>) -> Result<Response, Fehler> {
    if app.zahlung() != "test" {
        return Err(Fehler::neu(404, "Gibt es hier nicht."));
    }
    let t = jetzt();
    let db = app.db.lock().unwrap();
    let id = finde_bestellung(&db, &text(&v, "nr"), &text(&v, "k"))?;
    let r = Regeln::lies(&db)?;
    let z = kern::bezahle(&db, id, "test", &r, app.k.owner_mail.as_deref(), t)?;
    Ok(Json(json!({ "ok": true, "nr": z.nr, "neu": z.neu, "kaeufe": z.kaeufe, "stufe": z.stufe, "stufeVorher": z.stufe_vorher })).into_response())
}

pub async fn kasse_abbrechen(State(app): State<App>, h: HeaderMap, Json(v): Json<Value>) -> Result<Response, Fehler> {
    let t = jetzt();
    let db = app.db.lock().unwrap();
    let a = beginne(&app, &db, &h, t)?;
    kern::brich_ab(&db, &a.w, &text(&v, "nr"), &a.r, t)?;
    sicht(&app, &db, a, t)
}

/// Stand einer Bestellung für die Danke-Seite. Fragt bei Stripe nach, falls die Rückmeldung noch fehlt.
pub async fn bestellung(State(app): State<App>, Query(q): Query<HashMap<String, String>>) -> Result<Response, Fehler> {
    let (nr, k) = (q.get("nr").cloned().unwrap_or_default(), q.get("k").cloned().unwrap_or_default());
    let (id, status, zahlung, referenz): (i64, String, String, Option<String>) = {
        let db = app.db.lock().unwrap();
        let id = finde_bestellung(&db, &nr, &k)?;
        db.query_row("SELECT id, status, zahlung, zahlung_ref FROM bestellungen WHERE id = ?1", params![id], |z| Ok((z.get(0)?, z.get(1)?, z.get(2)?, z.get(3)?)))?
    };
    if status == "offen" && zahlung == "stripe" {
        if let Some(sid) = referenz {
            if stripe::ist_bezahlt(&app, &sid).await {
                let db = app.db.lock().unwrap();
                let r = Regeln::lies(&db)?;
                let _ = kern::bezahle(&db, id, &sid, &r, app.k.owner_mail.as_deref(), jetzt());
            }
        }
    }
    let db = app.db.lock().unwrap();
    let r = Regeln::lies(&db)?;
    let mut v = bestellung_json(&db, id)?;
    // Der wievielte Kauf des Kunden war das? Daraus ergibt sich, ob diese Bestellung den Rang gehoben hat.
    let (kunde, bezahlt): (i64, Option<i64>) = db.query_row("SELECT kunde_id, bezahlt FROM bestellungen WHERE id = ?1", params![id], |z| Ok((z.get(0)?, z.get(1)?)))?;
    let zaehlt = ["bezahlt", "versendet", "zugestellt", "rueckgabe"].contains(&v["status"].as_str().unwrap_or(""));
    if let (Some(b), true) = (bezahlt, zaehlt) {
        let n: i64 = db.query_row(
            &format!("SELECT (SELECT COUNT(*) FROM bestellungen WHERE kunde_id = ?1 AND status IN {} AND (bezahlt < ?2 OR (bezahlt = ?2 AND id <= ?3))) + (SELECT gutschrift FROM kunden WHERE id = ?1)", kern::ZAEHLT),
            params![kunde, b, id],
            |z| z.get(0),
        )?;
        let angerechnet: i64 = db.query_row("SELECT gutschrift FROM kunden WHERE id = ?1", params![kunde], |z| z.get(0))?;
        v["kauf"] = json!({ "nummer": n, "stufe": r.stufe(n), "stufeVorher": r.stufe(n - 1), "kaeufe": kern::kaeufe_von(&db, kunde)?, "angerechnet": angerechnet });
    }
    v["regeln"] = r.json();
    Ok(Json(v).into_response())
}
