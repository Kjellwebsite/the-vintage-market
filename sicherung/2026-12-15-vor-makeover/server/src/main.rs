//! The Vintage Market: ein Programm für Laden-API, Owner-Dashboard-API und (im Betrieb) die gebaute Seite.
//! Start: `cargo run --release` im Ordner server/. Einstellungen in server/.env (Vorlage: .env.beispiel).
mod db;
mod demo;
mod kern;
mod owner;
mod post;
mod stripe;
mod web;

use axum::extract::Request;
use axum::http::{HeaderValue, Method, StatusCode, header};
use axum::middleware::{self, Next};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use axum::Router;
use std::collections::HashMap;
use std::net::SocketAddr;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tower_http::compression::CompressionLayer;
use tower_http::services::{ServeDir, ServeFile};

pub struct Konfig {
    pub port: u16,
    pub daten: PathBuf,
    pub statisch: Option<PathBuf>,
    pub basis_url: String,
    pub entwurf: bool,
    pub owner_passwort: Option<String>,
    pub owner_mail: Option<String>,
    pub stripe_key: Option<String>,
    pub stripe_webhook: Option<String>,
    pub stripe_api: String,
    pub resend_key: Option<String>,
    pub mail_von: Option<String>,
    pub sicher: bool,
}

pub struct Zustand {
    pub db: Mutex<rusqlite::Connection>,
    pub k: Konfig,
    pub http: reqwest::Client,
    bremsen: Mutex<HashMap<String, (i64, u32)>>,
}
pub type App = Arc<Zustand>;

/// Versatz der Ladenuhr in Sekunden. Nur im Entwurf verstellbar: Prüfläufe stellen damit die Stunde vor einem Drop nach.
pub static UHR_VERSATZ: std::sync::atomic::AtomicI64 = std::sync::atomic::AtomicI64::new(0);

/// Die Uhr der Maschine, ohne Versatz. Für Bremsen und alles, was nicht dem Laden gehört.
pub fn echt() -> i64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs() as i64).unwrap_or(0)
}

/// Die Uhr des Ladens: Drops, Sperren, Fristen.
pub fn jetzt() -> i64 {
    echt() + UHR_VERSATZ.load(std::sync::atomic::Ordering::Relaxed)
}

impl Zustand {
    /// Bremse gegen Durchprobieren: true, solange im Zeitfenster höchstens `max` Versuche kamen.
    pub fn darf(&self, schluessel: &str, max: u32, fenster: i64) -> bool {
        let t = echt();
        let mut m = self.bremsen.lock().unwrap();
        if m.len() > 20_000 {
            m.retain(|_, v| v.0 > t);
        }
        let e = m.entry(schluessel.to_string()).or_insert((t + fenster, 0));
        if e.0 <= t {
            *e = (t + fenster, 0);
        }
        e.1 += 1;
        e.1 <= max
    }
    pub fn zahlung(&self) -> &'static str {
        if self.k.stripe_key.is_some() { "stripe" } else { "test" }
    }
    pub fn mail_an(&self) -> bool {
        self.k.resend_key.is_some() && self.k.mail_von.is_some()
    }
}

fn lies_konfig() -> Konfig {
    // .env neben dem Programm lesen; echte Umgebungsvariablen gehen vor
    let mut datei: HashMap<String, String> = HashMap::new();
    if let Ok(text) = std::fs::read_to_string(std::env::var("TVM_ENV").unwrap_or_else(|_| ".env".into())) {
        for zeile in text.lines() {
            let zeile = zeile.trim();
            if zeile.starts_with('#') {
                continue;
            }
            if let Some((k, v)) = zeile.split_once('=') {
                datei.insert(k.trim().to_string(), v.trim().trim_matches('"').to_string());
            }
        }
    }
    let wert = |k: &str| std::env::var(k).ok().or_else(|| datei.get(k).cloned()).filter(|v| !v.trim().is_empty());
    let an = |k: &str| wert(k).is_some_and(|v| v == "1" || v == "true");
    Konfig {
        port: wert("PORT").and_then(|p| p.parse().ok()).unwrap_or(4933),
        daten: PathBuf::from(wert("DATEN").unwrap_or_else(|| "daten".into())),
        statisch: wert("STATISCH").map(PathBuf::from),
        basis_url: wert("BASIS_URL").unwrap_or_else(|| "http://localhost:4932".into()).trim_end_matches('/').to_string(),
        entwurf: an("ENTWURF"),
        owner_passwort: wert("OWNER_PASSWORT"),
        owner_mail: wert("OWNER_MAIL"),
        stripe_key: wert("STRIPE_SECRET_KEY"),
        stripe_webhook: wert("STRIPE_WEBHOOK_SECRET"),
        stripe_api: wert("STRIPE_API").unwrap_or_else(|| "https://api.stripe.com".into()),
        resend_key: wert("RESEND_API_KEY"),
        mail_von: wert("MAIL_VON"),
        sicher: an("SICHER"),
    }
}

/// Schutz der API: Schreibende Anfragen brauchen den Kopf X-TVM (den eine fremde Seite nicht setzen kann), nichts wird zwischengespeichert.
async fn schutz(req: Request, next: Next) -> Response {
    let ist_rueckmeldung = req.uri().path().ends_with("/stripe/webhook");
    if req.method() != Method::GET && !ist_rueckmeldung && !req.headers().contains_key("x-tvm") {
        return (StatusCode::FORBIDDEN, "Anfrage ohne Kennung").into_response();
    }
    let mut a = next.run(req).await;
    a.headers_mut().insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    a.headers_mut().insert("x-robots-tag", HeaderValue::from_static("noindex"));
    a
}

/// Köpfe für die ausgelieferte Seite: gehashte Dateien lange halten, HTML immer frisch.
async fn koepfe(req: Request, next: Next) -> Response {
    let pfad = req.uri().path().to_string();
    let mut a = next.run(req).await;
    let h = a.headers_mut();
    if !pfad.starts_with("/api/") {
        let dauer = if pfad.starts_with("/assets/") || pfad.starts_with("/bilder/") {
            "public, max-age=31536000, immutable"
        } else if pfad.starts_with("/fonts/") || pfad.starts_with("/video/") || pfad.starts_with("/img/") {
            "public, max-age=604800"
        } else {
            "no-cache"
        };
        h.insert(header::CACHE_CONTROL, HeaderValue::from_static(dauer));
    }
    if pfad.starts_with("/owner") {
        h.insert("x-robots-tag", HeaderValue::from_static("noindex, nofollow"));
    }
    h.insert("x-content-type-options", HeaderValue::from_static("nosniff"));
    h.insert("referrer-policy", HeaderValue::from_static("strict-origin-when-cross-origin"));
    a
}

#[tokio::main]
async fn main() {
    let k = lies_konfig();
    std::fs::create_dir_all(k.daten.join("bilder")).expect("Datenordner");
    let verbindung = db::oeffne(k.daten.join("tvm.db").to_str().expect("Pfad")).expect("Datenbank");
    db::saeen(&verbindung, jetzt()).expect("Startdaten");

    match std::env::args().nth(1).as_deref() {
        Some("demo") => {
            demo::fuelle(&verbindung, jetzt()).expect("Demodaten");
            println!("Demodaten angelegt. Im Dashboard lassen sie sich mit einem Klick wieder entfernen.");
            return;
        }
        Some("demo-weg") => {
            demo::entferne(&verbindung).expect("Demodaten entfernen");
            println!("Demodaten entfernt.");
            return;
        }
        _ => {}
    }

    let port = k.port;
    let statisch = k.statisch.clone();
    let bilder = k.daten.join("bilder");
    let app: App = Arc::new(Zustand { db: Mutex::new(verbindung), k, http: reqwest::Client::new(), bremsen: Mutex::new(HashMap::new()) });

    let api = Router::new()
        .route("/laden", get(web::laden))
        .route("/tasche", post(web::tasche_dazu))
        .route("/tasche/weg", post(web::tasche_weg))
        .route("/reservieren", post(web::reservieren))
        .route("/alarm", post(web::alarm))
        .route("/alarm/ja", get(web::alarm_ja))
        .route("/alarm/ab", get(web::alarm_ab))
        .route("/entwurf", post(web::entwurf))
        .route("/konto", get(web::konto))
        .route("/konto/code", post(web::konto_code))
        .route("/konto/anmelden", post(web::konto_anmelden))
        .route("/konto/abmelden", post(web::konto_abmelden))
        .route("/konto/rueckgabe", post(web::konto_rueckgabe))
        .route("/kasse", post(web::kasse))
        .route("/kasse/test", post(web::kasse_test))
        .route("/kasse/abbrechen", post(web::kasse_abbrechen))
        .route("/bestellung", get(web::bestellung))
        .route("/stripe/webhook", post(stripe::webhook))
        .nest("/owner", owner::router())
        .layer(middleware::from_fn(schutz));

    let mut router = Router::new().nest("/api", api).nest_service("/bilder", ServeDir::new(bilder));
    if let Some(dir) = statisch {
        router = router.route_service("/teil/{kennung}", ServeFile::new(dir.join("teil/index.html"))).fallback_service(ServeDir::new(&dir).not_found_service(ServeFile::new(dir.join("404.html"))));
    }
    // Text (HTML, CSS, JS, JSON) geht gepackt raus; Bilder und Film sind es schon
    let router = router.layer(middleware::from_fn(koepfe)).layer(CompressionLayer::new()).with_state(app.clone());

    // Hintergrund: Abgelaufenes freigeben, Post verschicken
    let putzer = app.clone();
    tokio::spawn(async move {
        loop {
            tokio::time::sleep(Duration::from_secs(30)).await;
            let db = putzer.db.lock().unwrap();
            let t = jetzt();
            let _ = kern::raeume_auf(&db, t);
            let _ = db.execute("DELETE FROM sitzungen WHERE gesehen < ?1 AND kunde_id IS NULL AND owner = 0 AND id NOT IN (SELECT sitzung FROM tasche)", [t - 200 * 86400]);
            // Owner-Sitzungen zählen nach der echten Uhr: eine gestellte Ladenuhr darf den Owner nicht abmelden
            let _ = db.execute("DELETE FROM sitzungen WHERE owner = 1 AND angelegt < ?1", [echt() - 86400]);
        }
    });
    tokio::spawn(post::sende_schleife(app.clone()));

    let lauscher = tokio::net::TcpListener::bind(SocketAddr::from(([0, 0, 0, 0], port))).await.expect("Port belegt");
    println!("The Vintage Market läuft auf Port {port} (Zahlung: {}, Mail: {}, Entwurf: {})", app.zahlung(), if app.mail_an() { "Resend" } else { "nur Postausgang" }, app.k.entwurf);
    axum::serve(lauscher, router.into_make_service_with_connect_info::<SocketAddr>())
        .with_graceful_shutdown(async {
            let _ = tokio::signal::ctrl_c().await;
        })
        .await
        .expect("Server");
}
