//! Schnittstellen des Owner-Dashboards: Anmeldung, alle Daten auf einen Blick, Drops, Teile, Bilder, Bestellungen, Kunden, Regeln.
use crate::kern::{self, Erg, Fehler, Regeln, euro, zufall};
use crate::web::{gleich, keks};
use crate::{App, demo, jetzt, post};
use axum::body::Bytes;
use axum::extract::{DefaultBodyLimit, State};
use axum::http::{HeaderMap, HeaderValue, header};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post as post_route};
use axum::{Json, Router};
use rusqlite::types::Value as Sql;
use rusqlite::{Connection, OptionalExtension, params};
use serde_json::{Value, json};

pub fn router() -> Router<App> {
    Router::new()
        .route("/anmelden", post_route(anmelden))
        .route("/abmelden", post_route(abmelden))
        .route("/alles", get(alles))
        .route("/drop", post_route(drop_speichern))
        .route("/drop/weg", post_route(drop_weg))
        .route("/teil", post_route(teil_speichern))
        .route("/teil/weg", post_route(teil_weg))
        .route("/teil/drop", post_route(teil_drop))
        .route("/bild", post_route(bild).layer(DefaultBodyLimit::max(6 * 1024 * 1024)))
        .route("/bestellung", post_route(bestellung_aendern))
        .route("/kunde", post_route(kunde_aendern))
        .route("/regeln", post_route(regeln_speichern))
        .route("/alarm-senden", post_route(alarm_senden))
        .route("/demo-weg", post_route(demo_weg))
        .route("/test-weg", post_route(test_weg))
        .route("/uhr", post_route(uhr))
}

/// Stellt die Ladenuhr (nur im Entwurf): `jetzt` als Unixzeit, ohne Wert läuft wieder die echte Uhr.
async fn uhr(State(app): State<App>, h: HeaderMap, Json(v): Json<Value>) -> Result<Response, Fehler> {
    if !app.k.entwurf {
        return Err(Fehler::neu(404, "Das gibt es nur im Entwurf."));
    }
    pruefe(&app.db.lock().unwrap(), &h, jetzt())?;
    let versatz = v["jetzt"].as_i64().map(|ziel| ziel - crate::echt()).unwrap_or(0);
    crate::UHR_VERSATZ.store(versatz, std::sync::atomic::Ordering::Relaxed);
    Ok(Json(json!({ "ok": true, "jetzt": jetzt() })).into_response())
}

fn pruefe(db: &Connection, h: &HeaderMap, t: i64) -> Erg<()> {
    let id = keks(h, "tvm_o").unwrap_or_default();
    let _ = t;
    let n: i64 = db.query_row("SELECT COUNT(*) FROM sitzungen WHERE id = ?1 AND owner = 1 AND angelegt > ?2", params![id, crate::echt() - 12 * 3600], |z| z.get(0))?;
    if n == 1 { Ok(()) } else { Err(Fehler::neu(401, "Bitte anmelden.")) }
}

fn s(v: &Value, feld: &str) -> String {
    v[feld].as_str().unwrap_or("").trim().to_string()
}

async fn anmelden(State(app): State<App>, Json(v): Json<Value>) -> Result<Response, Fehler> {
    let Some(soll) = app.k.owner_passwort.clone() else {
        return Err(Fehler::neu(503, "Es ist noch kein Owner-Passwort gesetzt (OWNER_PASSWORT in server/.env)."));
    };
    if !app.darf("owner-anmeldung", 8, 900) {
        return Err(Fehler::neu(429, "Zu viele Versuche. In 15 Minuten geht es weiter."));
    }
    if !gleich(&soll, v["passwort"].as_str().unwrap_or("")) {
        return Err(Fehler::neu(401, "Das Passwort stimmt nicht."));
    }
    let t = crate::echt();
    let id = zufall(24);
    app.db.lock().unwrap().execute("INSERT INTO sitzungen (id, owner, angelegt, gesehen) VALUES (?1, 1, ?2, ?2)", params![id, t])?;
    let mut a = Json(json!({ "ok": true })).into_response();
    let keks = format!("tvm_o={id}; Path=/; Max-Age=43200; HttpOnly; SameSite=Strict{}", if app.k.sicher { "; Secure" } else { "" });
    a.headers_mut().append(header::SET_COOKIE, HeaderValue::from_str(&keks).expect("Cookie"));
    Ok(a)
}

async fn abmelden(State(app): State<App>, h: HeaderMap) -> Result<Response, Fehler> {
    app.db.lock().unwrap().execute("DELETE FROM sitzungen WHERE id = ?1 AND owner = 1", params![keks(&h, "tvm_o").unwrap_or_default()])?;
    let mut a = Json(json!({ "ok": true })).into_response();
    a.headers_mut().append(header::SET_COOKIE, HeaderValue::from_static("tvm_o=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict"));
    Ok(a)
}

fn liste(db: &Connection, sql: &str, zeile: impl Fn(&rusqlite::Row) -> rusqlite::Result<Value>) -> rusqlite::Result<Vec<Value>> {
    let mut st = db.prepare(sql)?;
    st.query_map([], |z| zeile(z))?.collect()
}

/// Der ganze Stand für das Dashboard in einer Antwort. Der Laden ist klein; gerechnet wird im Browser.
async fn alles(State(app): State<App>, h: HeaderMap) -> Result<Response, Fehler> {
    let t = jetzt();
    let db = app.db.lock().unwrap();
    pruefe(&db, &h, t)?;
    kern::raeume_auf(&db, t)?;
    let r = Regeln::lies(&db)?;
    let drops = liste(&db, "SELECT id, nr, titel, start, notiz, alarm_gesendet, demo FROM drops ORDER BY start DESC", |z| {
        Ok(json!({ "id": z.get::<_, i64>(0)?, "nr": z.get::<_, i64>(1)?, "titel": z.get::<_, String>(2)?, "start": z.get::<_, i64>(3)?, "notiz": z.get::<_, String>(4)?, "alarmGesendet": z.get::<_, Option<i64>>(5)?, "demo": z.get::<_, i64>(6)? == 1 }))
    })?;
    let kundenname: std::collections::HashMap<i64, String> = {
        let mut st = db.prepare("SELECT id, CASE WHEN name = '' THEN mail ELSE name END FROM kunden")?;
        st.query_map([], |z| Ok((z.get::<_, i64>(0)?, z.get::<_, String>(1)?)))?.collect::<Result<_, _>>()?
    };
    let offene_nr: std::collections::HashMap<i64, (String, i64)> = {
        let mut st = db.prepare("SELECT id, nr, frist FROM bestellungen WHERE status = 'offen'")?;
        st.query_map([], |z| Ok((z.get::<_, i64>(0)?, (z.get::<_, String>(1)?, z.get::<_, i64>(2)?))))?.collect::<Result<_, _>>()?
    };
    let teile: Vec<Value> = {
        let mut st = db.prepare(&format!("{} ORDER BY d.start DESC, t.reihenfolge, t.id", kern::TEIL_SQL))?;
        let zeilen: Vec<kern::TeilZ> = st.query_map([], kern::teil_aus)?.collect::<Result<_, _>>()?;
        zeilen
            .iter()
            .map(|x| {
                let lage = if x.status == "verkauft" || x.status == "entwurf" {
                    x.status.as_str()
                } else if x.bestellung_id.is_some() {
                    "kasse"
                } else if x.halt_bis.is_some_and(|b| b > t) {
                    "reserviert"
                } else if x.sperre_bis.is_some_and(|b| b > t) {
                    "tasche"
                } else {
                    "frei"
                };
                json!({
                    "nummer": x.id, "id": x.kennung, "dropId": x.drop_id, "drop": x.drop_nr, "marke": x.marke, "name": x.name, "preis": x.preis, "alt": x.alt_preis,
                    "groesse": x.groesse, "kat": x.kat, "zustand": x.zustand, "marker": x.marker, "bild": x.bild, "bildKlein": x.bild_klein, "b": x.bild_b, "h": x.bild_h,
                    "bildtext": x.bildtext, "beschreibung": x.beschreibung,
                    "mass": { "wort": x.mass_wort, "cm": x.mass_cm, "y": x.mass_y, "x0": x.mass_x0, "x1": x.mass_x1, "w": x.mass_w },
                    "laenge": x.laenge, "status": x.status, "lage": lage, "reihenfolge": x.reihenfolge, "aufrufe": x.aufrufe, "angelegt": x.angelegt, "demo": x.demo == 1,
                    "dropStart": x.drop_start,
                    "fotos": serde_json::from_str::<Value>(&x.fotos).unwrap_or_else(|_| json!([])),
                    "masse": serde_json::from_str::<Value>(&x.masse).unwrap_or_else(|_| json!([])),
                    "einkauf": x.einkauf,
                    // Bei wem das Teil gerade liegt und wie lange noch
                    "haltKunde": if lage == "reserviert" { x.halt_kunde.and_then(|k| kundenname.get(&k).cloned()) } else { None },
                    "bis": match lage { "reserviert" => x.halt_bis, "tasche" => x.sperre_bis, "kasse" => x.bestellung_id.and_then(|b| offene_nr.get(&b).map(|o| o.1)), _ => None },
                    "kasseNr": if lage == "kasse" { x.bestellung_id.and_then(|b| offene_nr.get(&b).map(|o| o.0.clone())) } else { None },
                })
            })
            .collect()
    };
    let mut posten: std::collections::HashMap<i64, Vec<Value>> = std::collections::HashMap::new();
    {
        let mut st = db.prepare("SELECT p.bestellung_id, p.marke, p.name, p.preis, p.bezahlt_preis, t.bild_klein, t.kennung, d.nr, t.kat FROM posten p JOIN teile t ON t.id = p.teil_id JOIN drops d ON d.id = t.drop_id")?;
        let zeilen = st.query_map([], |z| {
            Ok((z.get::<_, i64>(0)?, json!({ "marke": z.get::<_, String>(1)?, "name": z.get::<_, String>(2)?, "preis": z.get::<_, i64>(3)?, "bezahlt": z.get::<_, i64>(4)?, "bild": z.get::<_, String>(5)?, "id": z.get::<_, String>(6)?, "drop": z.get::<_, i64>(7)?, "kat": z.get::<_, String>(8)? })))
        })?;
        for z in zeilen {
            let (id, p) = z?;
            posten.entry(id).or_default().push(p);
        }
    }
    let bestellungen = liste(
        &db,
        "SELECT id, nr, status, mail, name, strasse, plz, ort, land, zwischensumme, rabatt, versand, summe, stufe, zahlung, sendung, angelegt, bezahlt, versendet, test, demo, kunde_id,
           zugestellt, rueckgabe, rueckgabe_grund, erstattet
         FROM bestellungen WHERE status NOT IN ('abgebrochen', 'verfallen') ORDER BY id DESC",
        |z| {
            let id: i64 = z.get(0)?;
            Ok(json!({
                "nr": z.get::<_, String>(1)?, "status": z.get::<_, String>(2)?, "mail": z.get::<_, String>(3)?, "name": z.get::<_, String>(4)?,
                "strasse": z.get::<_, String>(5)?, "plz": z.get::<_, String>(6)?, "ort": z.get::<_, String>(7)?, "land": z.get::<_, String>(8)?,
                "zwischensumme": z.get::<_, i64>(9)?, "rabatt": z.get::<_, i64>(10)?, "versand": z.get::<_, i64>(11)?, "summe": z.get::<_, i64>(12)?, "stufe": z.get::<_, i64>(13)?,
                "zahlung": z.get::<_, String>(14)?, "sendung": z.get::<_, String>(15)?, "angelegt": z.get::<_, i64>(16)?, "bezahlt": z.get::<_, Option<i64>>(17)?, "versendet": z.get::<_, Option<i64>>(18)?,
                "test": z.get::<_, i64>(19)? == 1, "demo": z.get::<_, i64>(20)? == 1, "kunde": z.get::<_, i64>(21)?, "posten": posten.get(&id).cloned().unwrap_or_default(),
                "zugestellt": z.get::<_, Option<i64>>(22)?, "rueckgabe": z.get::<_, Option<i64>>(23)?, "rueckgabeGrund": z.get::<_, String>(24)?, "erstattet": z.get::<_, Option<i64>>(25)?,
            }))
        },
    )?;
    let z = kern::ZAEHLT;
    let kunden = liste(
        &db,
        &format!("SELECT k.id, k.mail, k.name, k.gutschrift, k.angelegt, k.demo,
           (SELECT COUNT(*) FROM bestellungen b WHERE b.kunde_id = k.id AND b.status IN {z}),
           (SELECT COALESCE(SUM(summe), 0) FROM bestellungen b WHERE b.kunde_id = k.id AND b.status IN {z}),
           (SELECT MAX(bezahlt) FROM bestellungen b WHERE b.kunde_id = k.id AND b.status IN {z})
         FROM kunden k WHERE k.mail NOT LIKE 'vorfuehrung-%@tvm.test' ORDER BY k.id DESC"),
        |z| {
            let (gut, bestellt): (i64, i64) = (z.get(3)?, z.get(6)?);
            Ok(json!({ "id": z.get::<_, i64>(0)?, "mail": z.get::<_, String>(1)?, "name": z.get::<_, String>(2)?, "gutschrift": gut, "angelegt": z.get::<_, i64>(4)?, "demo": z.get::<_, i64>(5)? == 1,
                       "bestellungen": bestellt, "kaeufe": bestellt + gut, "stufe": r.stufe(bestellt + gut), "umsatz": z.get::<_, i64>(7)?, "letzter": z.get::<_, Option<i64>>(8)? }))
        },
    )?;
    let reservierungen = liste(&db, "SELECT r.kunde_id, d.nr, t.kennung, r.bis, r.angelegt, t.status FROM reservierungen r JOIN drops d ON d.id = r.drop_id LEFT JOIN teile t ON t.id = r.teil_id ORDER BY r.angelegt DESC", |z| {
        Ok(json!({ "kunde": z.get::<_, i64>(0)?, "drop": z.get::<_, i64>(1)?, "teil": z.get::<_, Option<String>>(2)?, "bis": z.get::<_, i64>(3)?, "angelegt": z.get::<_, i64>(4)?, "teilStatus": z.get::<_, Option<String>>(5)? }))
    })?;
    let alarm = liste(&db, "SELECT mail, bestaetigt, angelegt, demo FROM alarm ORDER BY angelegt DESC", |z| {
        Ok(json!({ "mail": z.get::<_, String>(0)?, "bestaetigt": z.get::<_, i64>(1)? == 1, "angelegt": z.get::<_, i64>(2)?, "demo": z.get::<_, i64>(3)? == 1 }))
    })?;
    let post = liste(&db, "SELECT an, betreff, text, art, angelegt, gesendet, fehler FROM post ORDER BY id DESC LIMIT 80", |z| {
        Ok(json!({ "an": z.get::<_, String>(0)?, "betreff": z.get::<_, String>(1)?, "text": z.get::<_, String>(2)?, "art": z.get::<_, String>(3)?, "angelegt": z.get::<_, i64>(4)?, "gesendet": z.get::<_, Option<i64>>(5)?, "fehler": z.get::<_, Option<String>>(6)? }))
    })?;
    let besuche = liste(&db, "SELECT tag, zahl FROM besuche ORDER BY tag DESC LIMIT 120", |z| Ok(json!({ "tag": z.get::<_, String>(0)?, "zahl": z.get::<_, i64>(1)? })))?;
    let hat_demo: i64 = db.query_row("SELECT (SELECT COUNT(*) FROM drops WHERE demo = 1) + (SELECT COUNT(*) FROM bestellungen WHERE demo = 1)", [], |z| z.get(0))?;
    Ok(Json(json!({
        "jetzt": t,
        "konfig": { "zahlung": app.zahlung(), "mailAn": app.mail_an(), "entwurf": app.k.entwurf, "demo": hat_demo > 0, "ownerMail": app.k.owner_mail.is_some() },
        "regeln": r.json(), "drops": drops, "teile": teile, "bestellungen": bestellungen, "kunden": kunden, "reservierungen": reservierungen, "alarm": alarm, "post": post, "besuche": besuche,
    }))
    .into_response())
}

async fn drop_speichern(State(app): State<App>, h: HeaderMap, Json(v): Json<Value>) -> Result<Response, Fehler> {
    let t = jetzt();
    let db = app.db.lock().unwrap();
    pruefe(&db, &h, t)?;
    let (Some(nr), Some(start)) = (v["nr"].as_i64(), v["start"].as_i64()) else { return Err(Fehler::neu(400, "Nummer und Startzeit fehlen.")) };
    if !(1..=9999).contains(&nr) || start < 1_500_000_000 {
        return Err(Fehler::neu(400, "Nummer oder Startzeit stimmen nicht."));
    }
    let doppelt: Option<i64> = db.query_row("SELECT id FROM drops WHERE nr = ?1", params![nr], |z| z.get(0)).optional()?;
    match v["id"].as_i64() {
        Some(id) => {
            if doppelt.is_some_and(|d| d != id) {
                return Err(Fehler::neu(409, &format!("Drop {nr} gibt es schon.")));
            }
            db.execute("UPDATE drops SET nr = ?1, titel = ?2, start = ?3, notiz = ?4 WHERE id = ?5", params![nr, s(&v, "titel"), start, s(&v, "notiz"), id])?;
        }
        None => {
            if doppelt.is_some() {
                return Err(Fehler::neu(409, &format!("Drop {nr} gibt es schon.")));
            }
            db.execute("INSERT INTO drops (nr, titel, start, notiz) VALUES (?1, ?2, ?3, ?4)", params![nr, s(&v, "titel"), start, s(&v, "notiz")])?;
        }
    }
    Ok(Json(json!({ "ok": true })).into_response())
}

/// Löscht einen Drop, solange noch kein Teil darin liegt.
async fn drop_weg(State(app): State<App>, h: HeaderMap, Json(v): Json<Value>) -> Result<Response, Fehler> {
    let t = jetzt();
    let db = app.db.lock().unwrap();
    pruefe(&db, &h, t)?;
    let id = v["id"].as_i64().unwrap_or(0);
    let teile: i64 = db.query_row("SELECT COUNT(*) FROM teile WHERE drop_id = ?1", params![id], |z| z.get(0))?;
    if teile > 0 {
        return Err(Fehler::neu(409, "In diesem Drop liegen noch Teile. Verschieb oder lösch sie zuerst."));
    }
    db.execute("DELETE FROM reservierungen WHERE drop_id = ?1", params![id])?;
    db.execute("DELETE FROM drops WHERE id = ?1", params![id])?;
    Ok(Json(json!({ "ok": true })).into_response())
}

/// Macht aus Marke und Name eine Kennung für die Adresse: „C.P. Company Goggle“ → „c-p-company-goggle“.
pub fn kennung_aus(text: &str) -> String {
    let mut aus = String::new();
    for z in text.to_lowercase().chars() {
        match z {
            'a'..='z' | '0'..='9' => aus.push(z),
            'ä' => aus.push_str("ae"),
            'ö' => aus.push_str("oe"),
            'ü' => aus.push_str("ue"),
            'ß' => aus.push_str("ss"),
            _ if !aus.ends_with('-') && !aus.is_empty() => aus.push('-'),
            _ => {}
        }
    }
    let kurz: String = aus.trim_matches('-').chars().take(60).collect();
    if kurz.is_empty() { "teil".into() } else { kurz.trim_matches('-').to_string() }
}

const GROESSEN: &[&str] = &["XS", "S", "M", "L", "XL", "XXL", "ONE"];

async fn teil_speichern(State(app): State<App>, h: HeaderMap, Json(v): Json<Value>) -> Result<Response, Fehler> {
    let t = jetzt();
    let db = app.db.lock().unwrap();
    pruefe(&db, &h, t)?;
    let feld = |f: &str, text: &str| Fehler::neu(400, text).mit(json!({ "feld": f }));
    let (marke, name) = (s(&v, "marke"), s(&v, "name"));
    if marke.is_empty() {
        return Err(feld("marke", "Die Marke fehlt."));
    }
    if name.is_empty() {
        return Err(feld("name", "Der Name fehlt."));
    }
    let preis = v["preis"].as_i64().filter(|p| (100..=10_000_000).contains(p)).ok_or_else(|| feld("preis", "Der Preis fehlt."))?;
    let alt = v["alt"].as_i64().filter(|a| *a > preis);
    let groesse = s(&v, "groesse");
    if !GROESSEN.contains(&groesse.as_str()) {
        return Err(feld("groesse", "Bitte eine Größe wählen."));
    }
    let kat = s(&v, "kat");
    if kat.is_empty() {
        return Err(feld("kat", "Die Kategorie fehlt."));
    }
    let zustand = v["zustand"].as_i64().filter(|z| (1..=10).contains(z)).ok_or_else(|| feld("zustand", "Zustand von 1 bis 10."))?;
    let drop_id: i64 = db.query_row("SELECT id FROM drops WHERE nr = ?1", params![v["drop"].as_i64()], |z| z.get(0)).optional()?.ok_or_else(|| feld("drop", "Diesen Drop gibt es nicht."))?;
    let status = if s(&v, "status") == "entwurf" { "entwurf" } else { "frei" };
    let marker = Some(s(&v, "marker")).filter(|m| !m.is_empty());
    let m = &v["mass"];
    let bild = s(&v, "bild");
    if !bild.is_empty() && !(bild.starts_with("/bilder/") || bild.starts_with("/img/")) {
        return Err(feld("bild", "Das Bild muss hochgeladen sein."));
    }
    // Weitere Fotos: nur hochgeladene oder mitgelieferte Bilder, höchstens acht
    let mut fotos: Vec<Value> = vec![];
    for f in v["fotos"].as_array().map(|a| a.as_slice()).unwrap_or(&[]).iter().take(8) {
        let pfad = s(f, "bild");
        if !(pfad.starts_with("/bilder/") || pfad.starts_with("/img/")) || pfad.contains("..") {
            return Err(feld("fotos", "Ein Foto ist nicht hochgeladen."));
        }
        fotos.push(json!({ "bild": pfad, "b": f["b"].as_i64().unwrap_or(0), "h": f["h"].as_i64().unwrap_or(0), "text": s(f, "text").chars().take(140).collect::<String>() }));
    }
    let mut masse: Vec<Value> = vec![];
    for z in v["masse"].as_array().map(|a| a.as_slice()).unwrap_or(&[]).iter().take(8) {
        let (wort, cm) = (s(z, "wort"), z["cm"].as_i64().unwrap_or(0));
        if !wort.is_empty() && (1..=400).contains(&cm) {
            masse.push(json!({ "wort": wort.chars().take(30).collect::<String>(), "cm": cm }));
        }
    }
    let einkauf = v["einkauf"].as_i64().filter(|e| (0..=10_000_000).contains(e));
    let mut werte: Vec<Sql> = vec![
        marke.clone().into(), name.clone().into(), preis.into(), alt.into(), groesse.into(), kat.into(), zustand.into(), marker.into(), bild.into(), s(&v, "bildKlein").into(),
        v["b"].as_i64().unwrap_or(0).into(), v["h"].as_i64().unwrap_or(0).into(), s(&v, "bildtext").into(), s(&v, "beschreibung").into(),
        Some(s(m, "wort")).filter(|w| !w.is_empty()).unwrap_or_else(|| "Brust".into()).into(), m["cm"].as_i64().unwrap_or(0).into(),
        m["y"].as_f64().into(), m["x0"].as_f64().into(), m["x1"].as_f64().into(), m["w"].as_f64().into(),
        v["laenge"].as_i64().filter(|l| *l > 0).into(), drop_id.into(), v["reihenfolge"].as_i64().unwrap_or(0).into(),
        Value::Array(fotos).to_string().into(), Value::Array(masse).to_string().into(), einkauf.into(),
    ];
    let kennung = match v["nummer"].as_i64() {
        Some(nummer) => {
            let (alt_status, kennung): (String, String) = db.query_row("SELECT status, kennung FROM teile WHERE id = ?1", params![nummer], |z| Ok((z.get(0)?, z.get(1)?))).optional()?.ok_or_else(|| Fehler::neu(404, "Dieses Teil gibt es nicht."))?;
            werte.push(nummer.into());
            db.execute(
                "UPDATE teile SET marke = ?1, name = ?2, preis = ?3, alt_preis = ?4, groesse = ?5, kat = ?6, zustand = ?7, marker = ?8, bild = ?9, bild_klein = ?10, bild_b = ?11, bild_h = ?12, bildtext = ?13, beschreibung = ?14,
                 mass_wort = ?15, mass_cm = ?16, mass_y = ?17, mass_x0 = ?18, mass_x1 = ?19, mass_w = ?20, laenge = ?21, drop_id = ?22, reihenfolge = ?23,
                 fotos = ?24, masse = ?25, einkauf = ?26 WHERE id = ?27",
                rusqlite::params_from_iter(werte.iter()),
            )?;
            // Verkaufte Teile bleiben verkauft; alles andere darf zwischen Entwurf und Frei wechseln.
            if alt_status != "verkauft" {
                db.execute("UPDATE teile SET status = ?1 WHERE id = ?2 AND bestellung_id IS NULL", params![status, nummer])?;
            }
            kennung
        }
        None => {
            let grund = kennung_aus(&format!("{marke} {name}"));
            let mut kennung = grund.clone();
            let mut n = 1;
            while db.query_row("SELECT COUNT(*) FROM teile WHERE kennung = ?1", params![kennung], |z| z.get::<_, i64>(0))? > 0 {
                n += 1;
                kennung = format!("{grund}-{n}");
            }
            werte.extend([Sql::from(kennung.clone()), Sql::from(status.to_string()), Sql::from(t)]);
            db.execute(
                "INSERT INTO teile (marke, name, preis, alt_preis, groesse, kat, zustand, marker, bild, bild_klein, bild_b, bild_h, bildtext, beschreibung, mass_wort, mass_cm, mass_y, mass_x0, mass_x1, mass_w, laenge, drop_id, reihenfolge, fotos, masse, einkauf, kennung, status, angelegt)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22, ?23, ?24, ?25, ?26, ?27, ?28, ?29)",
                rusqlite::params_from_iter(werte.iter()),
            )?;
            kennung
        }
    };
    Ok(Json(json!({ "ok": true, "id": kennung })).into_response())
}

/// Legt ein Teil in einen anderen Drop. Geht, solange es weder verkauft ist noch an einer offenen Bestellung hängt.
async fn teil_drop(State(app): State<App>, h: HeaderMap, Json(v): Json<Value>) -> Result<Response, Fehler> {
    let t = jetzt();
    let db = app.db.lock().unwrap();
    pruefe(&db, &h, t)?;
    let drop_id: i64 = db.query_row("SELECT id FROM drops WHERE nr = ?1", params![v["drop"].as_i64()], |z| z.get(0)).optional()?.ok_or_else(|| Fehler::neu(404, "Diesen Drop gibt es nicht."))?;
    let n = db.execute("UPDATE teile SET drop_id = ?1 WHERE id = ?2 AND status != 'verkauft' AND bestellung_id IS NULL", params![drop_id, v["nummer"].as_i64()])?;
    if n == 0 {
        return Err(Fehler::neu(409, "Dieses Teil lässt sich nicht mehr verschieben."));
    }
    Ok(Json(json!({ "ok": true })).into_response())
}

async fn teil_weg(State(app): State<App>, h: HeaderMap, Json(v): Json<Value>) -> Result<Response, Fehler> {
    let t = jetzt();
    let db = app.db.lock().unwrap();
    pruefe(&db, &h, t)?;
    let nummer = v["nummer"].as_i64().unwrap_or(0);
    let in_bestellung: i64 = db.query_row("SELECT COUNT(*) FROM posten WHERE teil_id = ?1", params![nummer], |z| z.get(0))?;
    if in_bestellung > 0 {
        return Err(Fehler::neu(409, "Dieses Teil steht in einer Bestellung und bleibt deshalb erhalten. Setz es stattdessen auf Entwurf."));
    }
    let bilder: Option<(String, String)> = db.query_row("SELECT bild, bild_klein FROM teile WHERE id = ?1", params![nummer], |z| Ok((z.get(0)?, z.get(1)?))).optional()?;
    let weitere: Vec<String> = db
        .query_row("SELECT fotos FROM teile WHERE id = ?1", params![nummer], |z| z.get::<_, String>(0))
        .optional()?
        .and_then(|f| serde_json::from_str::<Value>(&f).ok())
        .and_then(|f| f.as_array().map(|a| a.iter().filter_map(|x| x["bild"].as_str().map(String::from)).collect()))
        .unwrap_or_default();
    for sql in ["DELETE FROM tasche WHERE teil_id = ?1", "DELETE FROM gesehen WHERE teil_id = ?1", "UPDATE reservierungen SET teil_id = NULL WHERE teil_id = ?1", "DELETE FROM teile WHERE id = ?1"] {
        db.execute(sql, params![nummer])?;
    }
    // Hochgeladene Fotos des Teils mit entfernen, wenn kein anderes Teil sie nutzt
    if let Some((gross, klein)) = bilder {
        for pfad in [gross, klein].into_iter().chain(weitere) {
            let Some(name) = pfad.strip_prefix("/bilder/") else { continue };
            let genutzt: i64 = db.query_row("SELECT COUNT(*) FROM teile WHERE bild = ?1 OR bild_klein = ?1 OR instr(fotos, ?1) > 0", params![pfad], |z| z.get(0))?;
            if genutzt == 0 && !name.contains('/') && !name.contains("..") {
                let _ = std::fs::remove_file(app.k.daten.join("bilder").join(name));
            }
        }
    }
    Ok(Json(json!({ "ok": true })).into_response())
}

/// Nimmt ein Bild als Rohdaten an (WebP, PNG oder JPEG, höchstens 6 MB) und legt es unter einem zufälligen Namen ab.
async fn bild(State(app): State<App>, h: HeaderMap, daten: Bytes) -> Result<Response, Fehler> {
    let t = jetzt();
    pruefe(&app.db.lock().unwrap(), &h, t)?;
    let endung = if daten.len() > 12 && &daten[0..4] == b"RIFF" && &daten[8..12] == b"WEBP" {
        "webp"
    } else if daten.starts_with(&[0x89, b'P', b'N', b'G']) {
        "png"
    } else if daten.starts_with(&[0xFF, 0xD8, 0xFF]) {
        "jpg"
    } else {
        return Err(Fehler::neu(400, "Bitte ein Bild als WebP, PNG oder JPEG."));
    };
    let name = format!("{}.{endung}", zufall(10));
    std::fs::write(app.k.daten.join("bilder").join(&name), &daten).map_err(|e| {
        eprintln!("Bild speichern: {e}");
        Fehler::neu(500, "Das Bild ließ sich nicht speichern.")
    })?;
    Ok(Json(json!({ "pfad": format!("/bilder/{name}") })).into_response())
}

async fn bestellung_aendern(State(app): State<App>, h: HeaderMap, Json(v): Json<Value>) -> Result<Response, Fehler> {
    let t = jetzt();
    let db = app.db.lock().unwrap();
    pruefe(&db, &h, t)?;
    let (id, status, mail, name, nr): (i64, String, String, String, String) =
        db.query_row("SELECT id, status, mail, name, nr FROM bestellungen WHERE nr = ?1", params![s(&v, "nr")], |z| Ok((z.get(0)?, z.get(1)?, z.get(2)?, z.get(3)?, z.get(4)?))).optional()?.ok_or_else(|| Fehler::neu(404, "Diese Bestellung gibt es nicht."))?;
    match (s(&v, "aktion").as_str(), status.as_str()) {
        ("versendet", "bezahlt") => {
            let sendung = s(&v, "sendung");
            db.execute("UPDATE bestellungen SET status = 'versendet', versendet = ?1, sendung = ?2 WHERE id = ?3", params![t, sendung, id])?;
            let folge = if sendung.is_empty() { String::new() } else { format!("\n\nSendungsnummer (DHL): {sendung}") };
            post::lege(&db, &mail, &format!("Deine Bestellung {nr} ist unterwegs"), &format!("Hallo {name},\n\ndein Paket ist heute rausgegangen.{folge}\n\nThe Vintage Market"), "versand", t)?;
        }
        ("zugestellt", "versendet") => {
            db.execute("UPDATE bestellungen SET status = 'zugestellt', zugestellt = ?1 WHERE id = ?2", params![t, id])?;
        }
        ("erstattet", "rueckgabe" | "klaerung" | "versendet" | "zugestellt") => {
            // Erstattung nimmt den Kauf aus der Zählung. Die Teile gehen zurück in den Drop oder in den Entwurf.
            let ziel = if v["zurueck"].as_bool().unwrap_or(true) { "frei" } else { "entwurf" };
            let tx = db.unchecked_transaction()?;
            tx.execute("UPDATE bestellungen SET status = 'erstattet', erstattet = ?1 WHERE id = ?2", params![t, id])?;
            tx.execute("UPDATE teile SET status = ?1, bestellung_id = NULL WHERE bestellung_id = ?2", params![ziel, id])?;
            kern::pruefe_halt(&tx, id, t)?;
            post::lege(&tx, &mail, &format!("Erstattung zu {nr}"), &format!("Hallo {name},\n\ndie Rückgabe zu {nr} ist bei uns angekommen. Wir erstatten den Betrag auf dem Weg, auf dem du bezahlt hast.\n\nThe Vintage Market"), "rueckgabe", t)?;
            tx.commit()?;
        }
        ("sendung", "versendet" | "zugestellt") => {
            db.execute("UPDATE bestellungen SET sendung = ?1 WHERE id = ?2", params![s(&v, "sendung"), id])?;
        }
        ("storniert", "bezahlt" | "klaerung" | "offen") => {
            // Storno nimmt den Kauf aus der Zählung. Die Teile gehen zurück in den Drop oder in den Entwurf.
            let ziel = if v["zurueck"].as_bool().unwrap_or(true) { "frei" } else { "entwurf" };
            let tx = db.unchecked_transaction()?;
            tx.execute("UPDATE bestellungen SET status = 'storniert' WHERE id = ?1", params![id])?;
            tx.execute("UPDATE teile SET status = ?1, bestellung_id = NULL WHERE bestellung_id = ?2", params![ziel, id])?;
            kern::pruefe_halt(&tx, id, t)?;
            tx.commit()?;
        }
        (a, st) => return Err(Fehler::neu(409, &format!("„{a}“ geht bei einer Bestellung im Stand „{st}“ nicht."))),
    }
    Ok(Json(json!({ "ok": true })).into_response())
}

async fn kunde_aendern(State(app): State<App>, h: HeaderMap, Json(v): Json<Value>) -> Result<Response, Fehler> {
    let t = jetzt();
    let db = app.db.lock().unwrap();
    pruefe(&db, &h, t)?;
    let gutschrift = v["gutschrift"].as_i64().filter(|g| (0..=99).contains(g)).ok_or_else(|| Fehler::neu(400, "Angerechnete Käufe: 0 bis 99."))?;
    db.execute("UPDATE kunden SET gutschrift = ?1 WHERE id = ?2", params![gutschrift, v["id"].as_i64()])?;
    if let Some(k) = v["id"].as_i64() {
        kern::pruefe_halt_kunde(&db, k, t)?;
    }
    Ok(Json(json!({ "ok": true })).into_response())
}

async fn regeln_speichern(State(app): State<App>, h: HeaderMap, Json(v): Json<Value>) -> Result<Response, Fehler> {
    let t = jetzt();
    let db = app.db.lock().unwrap();
    pruefe(&db, &h, t)?;
    let felder: &[(&str, &str, i64, i64)] = &[
        ("silberAb", "silber_ab", 1, 50),
        ("goldAb", "gold_ab", 2, 99),
        ("rabatt", "rabatt_prozent", 0, 50),
        ("frueherStunden", "frueher_stunden", 0, 168),
        ("reservStunden", "reserv_stunden", 1, 168),
        ("tascheMinuten", "tasche_minuten", 1, 120),
        ("freiAb", "frei_ab", 0, 10_000_000),
        ("versand", "versand", 0, 100_000),
        ("versandEu", "versand_eu", 0, 100_000),
    ];
    let mut neu = vec![];
    for (ein, spalte, min, max) in felder {
        let w = v[*ein].as_i64().filter(|w| (*min..=*max).contains(w)).ok_or_else(|| Fehler::neu(400, &format!("Der Wert für „{ein}“ muss zwischen {min} und {max} liegen.")).mit(json!({ "feld": ein })))?;
        neu.push((*spalte, w));
    }
    if neu[1].1 <= neu[0].1 {
        return Err(Fehler::neu(400, "Gold muss mehr Käufe brauchen als Silber.").mit(json!({ "feld": "goldAb" })));
    }
    for (spalte, w) in neu {
        db.execute("INSERT INTO regeln (schluessel, wert) VALUES (?1, ?2) ON CONFLICT(schluessel) DO UPDATE SET wert = ?2", params![spalte, w])?;
    }
    Ok(Json(json!({ "ok": true })).into_response())
}

/// Stellt die Alarm-Mail für einen Drop in den Postausgang: eine Mail je bestätigter Adresse.
async fn alarm_senden(State(app): State<App>, h: HeaderMap, Json(v): Json<Value>) -> Result<Response, Fehler> {
    let t = jetzt();
    let db = app.db.lock().unwrap();
    pruefe(&db, &h, t)?;
    let (id, nr, gesendet): (i64, i64, Option<i64>) = db.query_row("SELECT id, nr, alarm_gesendet FROM drops WHERE nr = ?1", params![v["nr"].as_i64()], |z| Ok((z.get(0)?, z.get(1)?, z.get(2)?))).optional()?.ok_or_else(|| Fehler::neu(404, "Diesen Drop gibt es nicht."))?;
    if gesendet.is_some() && !v["nochmal"].as_bool().unwrap_or(false) {
        return Err(Fehler::neu(409, &format!("Der Alarm für Drop {nr} ist schon raus.")));
    }
    let teile: i64 = db.query_row("SELECT COUNT(*) FROM teile WHERE drop_id = ?1 AND status = 'frei'", params![id], |z| z.get(0))?;
    let ab: i64 = db.query_row("SELECT COALESCE(MIN(preis), 0) FROM teile WHERE drop_id = ?1 AND status = 'frei'", params![id], |z| z.get(0))?;
    let mut st = db.prepare("SELECT mail, schluessel FROM alarm WHERE bestaetigt = 1 AND demo = 0")?;
    let leute: Vec<(String, String)> = st.query_map([], |z| Ok((z.get(0)?, z.get(1)?)))?.collect::<Result<_, _>>()?;
    for (mail, schluessel) in &leute {
        let text = format!(
            "Drop {nr} startet heute um 18 Uhr: {teile} Teile, ab {}. Jedes gibt es einmal.\n\n{}/#drop\n\nGold ist schon seit gestern drin. Dein Rang steigt mit jedem Kauf.\n\nAbmelden: {}/api/alarm/ab?t={schluessel}\n\nThe Vintage Market",
            euro(ab),
            app.k.basis_url,
            app.k.basis_url
        );
        post::lege(&db, mail, &format!("Drop {nr} startet um 18 Uhr"), &text, "drop", t)?;
    }
    db.execute("UPDATE drops SET alarm_gesendet = ?1 WHERE id = ?2", params![t, id])?;
    Ok(Json(json!({ "ok": true, "mails": leute.len() })).into_response())
}

async fn demo_weg(State(app): State<App>, h: HeaderMap) -> Result<Response, Fehler> {
    let t = jetzt();
    let db = app.db.lock().unwrap();
    pruefe(&db, &h, t)?;
    demo::entferne(&db)?;
    Ok(Json(json!({ "ok": true })).into_response())
}

/// Entfernt Bestellungen aus der Testzahlung und stellt deren Teile wieder in den Drop.
async fn test_weg(State(app): State<App>, h: HeaderMap) -> Result<Response, Fehler> {
    let t = jetzt();
    let db = app.db.lock().unwrap();
    pruefe(&db, &h, t)?;
    let tx = db.unchecked_transaction()?;
    tx.execute("UPDATE teile SET status = 'frei', bestellung_id = NULL WHERE bestellung_id IN (SELECT id FROM bestellungen WHERE test = 1 AND demo = 0)", [])?;
    tx.execute("DELETE FROM posten WHERE bestellung_id IN (SELECT id FROM bestellungen WHERE test = 1 AND demo = 0)", [])?;
    let n = tx.execute("DELETE FROM bestellungen WHERE test = 1 AND demo = 0", [])?;
    // Prüfläufe melden sich mit pruefung-…@tvm.test an: Sitzungen, Reservierungen, Alarm und Post dieser Adressen mit entfernen
    let probe = "SELECT id FROM kunden WHERE mail LIKE '%pruefung%@tvm.test'";
    tx.execute(&format!("UPDATE teile SET halt_kunde = NULL, halt_bis = NULL WHERE halt_kunde IN ({probe})"), [])?;
    tx.execute(&format!("DELETE FROM reservierungen WHERE kunde_id IN ({probe})"), [])?;
    tx.execute(&format!("DELETE FROM sitzungen WHERE kunde_id IN ({probe})"), [])?;
    tx.execute("DELETE FROM post WHERE an LIKE '%pruefung%@tvm.test'", [])?;
    tx.execute("DELETE FROM alarm WHERE mail LIKE '%pruefung%@tvm.test'", [])?;
    tx.execute("DELETE FROM codes WHERE mail LIKE '%pruefung%@tvm.test'", [])?;
    tx.execute("DELETE FROM kunden WHERE mail LIKE '%pruefung%@tvm.test' AND id NOT IN (SELECT kunde_id FROM bestellungen)", [])?;
    tx.execute("DELETE FROM kunden WHERE demo = 0 AND gutschrift = 0 AND id NOT IN (SELECT kunde_id FROM bestellungen) AND id NOT IN (SELECT kunde_id FROM sitzungen WHERE kunde_id IS NOT NULL)", [])?;
    tx.commit()?;
    Ok(Json(json!({ "ok": true, "entfernt": n })).into_response())
}

#[cfg(test)]
mod pruefung {
    use super::kennung_aus;

    #[test]
    fn kennung_fuer_die_adresse() {
        assert_eq!(kennung_aus("C.P. Company Goggle Softshell"), "c-p-company-goggle-softshell");
        assert_eq!(kennung_aus("  Größe Ärmel – Weiß!  "), "groesse-aermel-weiss");
        assert_eq!(kennung_aus("???"), "teil");
    }
}
