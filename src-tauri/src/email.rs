//! Meeting summaries and "Email this" sent from the user's own SMTP account.
//! The password lives in the Windows Credential Manager (keyring), never in the webview's storage.

use lettre::message::{header::ContentType, Mailbox, MultiPart, SinglePart};
use lettre::transport::smtp::authentication::Credentials;
use lettre::transport::smtp::client::{Tls, TlsParameters};
use lettre::{AsyncSmtpTransport, AsyncTransport, Message, Tokio1Executor};
use serde::Deserialize;
use std::time::Duration;

const SERVICE: &str = "com.geekbye.pavleur.smtp";

#[derive(Deserialize)]
pub struct SmtpSettings {
    host: String,
    port: u16,
    /// "starttls" (587), "tls" (465) or "none" (local relays only)
    security: String,
    username: String,
    from: String,
}

#[tauri::command]
pub fn smtp_save_password(username: String, password: String) -> Result<(), String> {
    let entry = keyring::Entry::new(SERVICE, &username).map_err(|e| e.to_string())?;
    if password.is_empty() {
        let _ = entry.delete_credential();
        return Ok(());
    }
    entry.set_password(&password).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn smtp_has_password(username: String) -> bool {
    keyring::Entry::new(SERVICE, &username)
        .and_then(|e| e.get_password())
        .map(|p| !p.is_empty())
        .unwrap_or(false)
}

fn mailbox(addr: &str) -> Result<Mailbox, String> {
    addr.trim().parse::<Mailbox>().map_err(|_| format!("\"{}\" is not a valid email address", addr.trim()))
}

#[tauri::command]
pub async fn smtp_send(
    settings: SmtpSettings,
    to: Vec<String>,
    subject: String,
    text: String,
    html: String,
) -> Result<String, String> {
    let to: Vec<String> = to.into_iter().filter(|a| !a.trim().is_empty()).take(5).collect();
    if to.is_empty() {
        return Err("Add at least one address".into());
    }
    let mut builder = Message::builder()
        .from(mailbox(&settings.from)?)
        .to(mailbox(&to[0])?)
        .subject(subject);
    for cc in &to[1..] {
        builder = builder.cc(mailbox(cc)?);
    }
    let message = builder
        .multipart(
            MultiPart::alternative()
                .singlepart(SinglePart::builder().header(ContentType::TEXT_PLAIN).body(text))
                .singlepart(SinglePart::builder().header(ContentType::TEXT_HTML).body(html)),
        )
        .map_err(|e| e.to_string())?;

    let password = keyring::Entry::new(SERVICE, &settings.username)
        .and_then(|e| e.get_password())
        .unwrap_or_default();
    let tls = TlsParameters::new(settings.host.clone()).map_err(|e| e.to_string())?;
    let mut transport = AsyncSmtpTransport::<Tokio1Executor>::builder_dangerous(&settings.host)
        .port(settings.port)
        .timeout(Some(Duration::from_secs(30)));
    transport = match settings.security.as_str() {
        "tls" => transport.tls(Tls::Wrapper(tls)),
        "none" => transport.tls(Tls::None),
        _ => transport.tls(Tls::Required(tls)),
    };
    if !settings.username.is_empty() {
        transport = transport.credentials(Credentials::new(settings.username.clone(), password));
    }
    let response = transport
        .build()
        .send(message)
        .await
        .map_err(|e| format!("The mail server refused or could not be reached: {}", e))?;
    Ok(response.message().collect::<Vec<_>>().join(" "))
}
