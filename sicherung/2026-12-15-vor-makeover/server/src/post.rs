//! Postausgang. Jede Mail landet zuerst in der Tabelle `post`. Mit RESEND_API_KEY und MAIL_VON geht sie wirklich raus,
//! sonst bleibt sie dort liegen und ist im Dashboard zu lesen.
use crate::App;
use rusqlite::{Connection, params};
use serde_json::json;
use std::time::Duration;

pub fn lege(c: &Connection, an: &str, betreff: &str, text: &str, art: &str, jetzt: i64) -> rusqlite::Result<()> {
    c.execute("INSERT INTO post (an, betreff, text, art, angelegt) VALUES (?1, ?2, ?3, ?4, ?5)", params![an, betreff, text, art, jetzt])?;
    Ok(())
}

/// Läuft im Hintergrund und verschickt, was im Postausgang wartet.
pub async fn sende_schleife(app: App) {
    let (Some(schluessel), Some(von)) = (app.k.resend_key.clone(), app.k.mail_von.clone()) else { return };
    loop {
        let wartend: Vec<(i64, String, String, String)> = {
            let db = app.db.lock().unwrap();
            let mut st = match db.prepare("SELECT id, an, betreff, text FROM post WHERE gesendet IS NULL AND versuche < 5 ORDER BY id LIMIT 20") {
                Ok(s) => s,
                Err(_) => return,
            };
            st.query_map([], |z| Ok((z.get(0)?, z.get(1)?, z.get(2)?, z.get(3)?))).map(|z| z.filter_map(Result::ok).collect()).unwrap_or_default()
        };
        for (id, an, betreff, text) in wartend {
            let antwort = app.http.post("https://api.resend.com/emails").bearer_auth(&schluessel).json(&json!({ "from": von, "to": [an], "subject": betreff, "text": text })).timeout(Duration::from_secs(15)).send().await;
            let fehler = match antwort {
                Ok(a) if a.status().is_success() => None,
                Ok(a) => Some(format!("Antwort {}", a.status().as_u16())),
                Err(e) => Some(e.to_string()),
            };
            let db = app.db.lock().unwrap();
            let jetzt = crate::jetzt();
            let _ = match fehler {
                None => db.execute("UPDATE post SET gesendet = ?1, fehler = NULL WHERE id = ?2", params![jetzt, id]),
                Some(f) => db.execute("UPDATE post SET versuche = versuche + 1, fehler = ?1 WHERE id = ?2", params![f, id]),
            };
        }
        tokio::time::sleep(Duration::from_secs(20)).await;
    }
}
