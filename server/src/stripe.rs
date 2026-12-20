//! Stripe Checkout. Der Betrag entsteht immer aus der Bestellung in der Datenbank, nie aus dem Browser.
//! Gebucht wird über die signierte Rückmeldung und, als zweite Tür, wenn der Käufer zurückkommt.
use crate::kern::{self, Fehler, Regeln};
use crate::{App, jetzt};
use axum::body::Bytes;
use axum::extract::State;
use axum::http::{HeaderMap, StatusCode};
use hmac::{Hmac, Mac};
use rusqlite::{OptionalExtension, params};
use serde_json::Value;
use sha2::Sha256;
use std::time::Duration;
use subtle::ConstantTimeEq;

/// Legt die Bezahlseite bei Stripe an und liefert (Adresse der Bezahlseite, Kennung der Stripe-Sitzung).
pub async fn starte(app: &App, bestellung: i64) -> Result<(String, String), Fehler> {
    let schluessel = app.k.stripe_key.clone().ok_or_else(|| Fehler::neu(500, "Stripe ist nicht eingerichtet."))?;
    let felder: Vec<(String, String)> = {
        let db = app.db.lock().unwrap();
        let (nr, geheim, mail, versand, frist): (String, String, String, i64, i64) =
            db.query_row("SELECT nr, schluessel, mail, versand, frist FROM bestellungen WHERE id = ?1", params![bestellung], |z| Ok((z.get(0)?, z.get(1)?, z.get(2)?, z.get(3)?, z.get(4)?)))?;
        let mut f = vec![
            ("mode".to_string(), "payment".to_string()),
            ("locale".into(), "de".into()),
            ("client_reference_id".into(), nr.clone()),
            ("customer_email".into(), mail),
            ("expires_at".into(), frist.to_string()),
            ("success_url".into(), format!("{}/danke/?nr={nr}&k={geheim}", app.k.basis_url)),
            ("cancel_url".into(), format!("{}/kasse/?offen={nr}", app.k.basis_url)),
        ];
        let mut st = db.prepare("SELECT marke, name, bezahlt_preis FROM posten WHERE bestellung_id = ?1")?;
        let mut posten: Vec<(String, i64)> = st.query_map(params![bestellung], |z| Ok((format!("{} {}", z.get::<_, String>(0)?, z.get::<_, String>(1)?), z.get(2)?)))?.collect::<Result<_, _>>()?;
        if versand > 0 {
            posten.push(("Versand".into(), versand));
        }
        for (i, (name, cent)) in posten.iter().enumerate() {
            f.push((format!("line_items[{i}][quantity]"), "1".into()));
            f.push((format!("line_items[{i}][price_data][currency]"), "eur".into()));
            f.push((format!("line_items[{i}][price_data][unit_amount]"), cent.to_string()));
            f.push((format!("line_items[{i}][price_data][product_data][name]"), name.clone()));
        }
        f
    };
    let rumpf: String = felder.iter().map(|(k, v)| format!("{}={}", prozent(k), prozent(v))).collect::<Vec<_>>().join("&");
    let antwort = app
        .http
        .post(format!("{}/v1/checkout/sessions", app.k.stripe_api))
        .bearer_auth(&schluessel)
        .header("content-type", "application/x-www-form-urlencoded")
        .body(rumpf)
        .timeout(Duration::from_secs(20))
        .send()
        .await
        .map_err(|e| Fehler::neu(502, &format!("Stripe antwortet nicht: {e}")))?;
    let ok = antwort.status().is_success();
    let v: Value = antwort.json().await.map_err(|_| Fehler::neu(502, "Stripe hat unlesbar geantwortet."))?;
    match (ok, v["url"].as_str(), v["id"].as_str()) {
        (true, Some(url), Some(id)) => Ok((url.to_string(), id.to_string())),
        _ => {
            eprintln!("Stripe: {}", v["error"]["message"].as_str().unwrap_or("unbekannter Fehler"));
            Err(Fehler::neu(502, "Die Zahlung ließ sich nicht starten. Versuch es gleich noch einmal."))
        }
    }
}

/// Fragt Stripe, ob die Sitzung bezahlt ist (wenn der Käufer vor der Rückmeldung zurück ist).
pub async fn ist_bezahlt(app: &App, stripe_sitzung: &str) -> bool {
    let Some(schluessel) = app.k.stripe_key.clone() else { return false };
    let Ok(a) = app.http.get(format!("{}/v1/checkout/sessions/{stripe_sitzung}", app.k.stripe_api)).bearer_auth(&schluessel).timeout(Duration::from_secs(15)).send().await else { return false };
    let Ok(v) = a.json::<Value>().await else { return false };
    v["payment_status"] == "paid"
}

/// Prüft den Kopf `Stripe-Signature` (t=…,v1=…) gegen den Rohtext. Älter als fünf Minuten gilt nicht.
pub fn signatur_stimmt(geheim: &str, kopf: &str, rumpf: &[u8], jetzt: i64) -> bool {
    let mut zeit = None;
    let mut zeichen: Vec<&str> = vec![];
    for teil in kopf.split(',') {
        match teil.trim().split_once('=') {
            Some(("t", v)) => zeit = v.parse::<i64>().ok(),
            Some(("v1", v)) => zeichen.push(v),
            _ => {}
        }
    }
    let Some(t) = zeit else { return false };
    if (jetzt - t).abs() > 300 {
        return false;
    }
    let Ok(mut mac) = Hmac::<Sha256>::new_from_slice(geheim.as_bytes()) else { return false };
    mac.update(t.to_string().as_bytes());
    mac.update(b".");
    mac.update(rumpf);
    let soll = hex::encode(mac.finalize().into_bytes());
    zeichen.iter().any(|z| z.as_bytes().ct_eq(soll.as_bytes()).into())
}

pub async fn webhook(State(app): State<App>, kopf: HeaderMap, rumpf: Bytes) -> StatusCode {
    let Some(geheim) = app.k.stripe_webhook.clone() else { return StatusCode::NOT_FOUND };
    let sig = kopf.get("stripe-signature").and_then(|v| v.to_str().ok()).unwrap_or("");
    let t = jetzt();
    if !signatur_stimmt(&geheim, sig, &rumpf, t) {
        return StatusCode::BAD_REQUEST;
    }
    let Ok(v) = serde_json::from_slice::<Value>(&rumpf) else { return StatusCode::BAD_REQUEST };
    let obj = &v["data"]["object"];
    let nr = obj["client_reference_id"].as_str().unwrap_or("");
    let db = app.db.lock().unwrap();
    let id: Option<i64> = db.query_row("SELECT id FROM bestellungen WHERE nr = ?1", params![nr], |z| z.get(0)).optional().unwrap_or(None);
    let Some(id) = id else { return StatusCode::OK };
    match v["type"].as_str() {
        Some("checkout.session.completed") | Some("checkout.session.async_payment_succeeded") if obj["payment_status"] == "paid" => {
            // Betrag gegen die Bestellung halten, bevor gebucht wird
            let summe: i64 = db.query_row("SELECT summe FROM bestellungen WHERE id = ?1", params![id], |z| z.get(0)).unwrap_or(-1);
            if obj["amount_total"].as_i64() != Some(summe) || obj["currency"] != "eur" {
                eprintln!("Stripe: Betrag zu {nr} passt nicht ({} statt {summe})", obj["amount_total"]);
                return StatusCode::OK;
            }
            let Ok(r) = Regeln::lies(&db) else { return StatusCode::INTERNAL_SERVER_ERROR };
            let _ = kern::bezahle(&db, id, obj["id"].as_str().unwrap_or("stripe"), &r, app.k.owner_mail.as_deref(), t);
        }
        Some("checkout.session.expired") => {
            let _ = db.execute("UPDATE bestellungen SET status = 'verfallen' WHERE id = ?1 AND status = 'offen'", params![id]);
            let _ = kern::raeume_auf(&db, t);
        }
        _ => {}
    }
    StatusCode::OK
}

/// Prozent-Kodierung für Formularfelder (alles außer unreservierten Zeichen).
fn prozent(s: &str) -> String {
    let mut aus = String::with_capacity(s.len());
    for b in s.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => aus.push(b as char),
            _ => aus.push_str(&format!("%{b:02X}")),
        }
    }
    aus
}

#[cfg(test)]
mod pruefung {
    use super::*;

    fn zeichne(geheim: &str, t: i64, rumpf: &[u8]) -> String {
        let mut mac = Hmac::<Sha256>::new_from_slice(geheim.as_bytes()).unwrap();
        mac.update(format!("{t}.").as_bytes());
        mac.update(rumpf);
        format!("t={t},v1={}", hex::encode(mac.finalize().into_bytes()))
    }

    #[test]
    fn signatur_nur_mit_richtigem_schluessel_text_und_frischer_zeit() {
        let rumpf = br#"{"type":"checkout.session.completed"}"#;
        let kopf = zeichne("whsec_abc", 1000, rumpf);
        assert!(signatur_stimmt("whsec_abc", &kopf, rumpf, 1100));
        assert!(!signatur_stimmt("whsec_xyz", &kopf, rumpf, 1100));
        assert!(!signatur_stimmt("whsec_abc", &kopf, br#"{"type":"anders"}"#, 1100));
        assert!(!signatur_stimmt("whsec_abc", &kopf, rumpf, 1000 + 301));
        assert!(!signatur_stimmt("whsec_abc", "t=1000", rumpf, 1100));
        assert!(!signatur_stimmt("whsec_abc", "", rumpf, 1100));
    }

    #[test]
    fn formularfelder_werden_kodiert() {
        assert_eq!(prozent("line_items[0][quantity]"), "line_items%5B0%5D%5Bquantity%5D");
        assert_eq!(prozent("C.P. Company & Söhne"), "C.P.%20Company%20%26%20S%C3%B6hne");
    }
}
