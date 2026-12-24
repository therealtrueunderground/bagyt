//! Optional OpenAI tutor bridge for the Desktop host ("Bagyt AI").
//!
//! The API key comes only from the OPENAI_API_KEY environment variable, which
//! scripts/launch.mjs reads from the project's `.env`. It is never stored by the
//! app and never returned to the WebView: the WebView can only ask whether a key
//! is present and send a bounded conversation that this module forwards to the
//! OpenAI Responses API.

use serde::{Deserialize, Serialize};

pub const MODEL: &str = "gpt-6-luna";
const ENDPOINT: &str = "https://api.openai.com/v1/responses";
const MAX_INSTRUCTIONS: usize = 6_000;
const MAX_MESSAGES: usize = 12;
const MAX_MESSAGE: usize = 2_000;

pub type Result<T> = std::result::Result<T, &'static str>;

#[derive(Debug, Clone, Deserialize, Serialize, PartialEq)]
pub struct Message {
    pub role: String,
    pub text: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct Ask {
    pub instructions: String,
    pub messages: Vec<Message>,
}

#[derive(Debug, Serialize, PartialEq)]
pub struct Status {
    pub configured: bool,
    pub model: &'static str,
}

/// Accept the shapes OpenAI issues (`sk-…`, `sk-proj-…`) without echoing the value anywhere.
pub fn valid_key(key: &str) -> bool {
    key.starts_with("sk-")
        && (20..=400).contains(&key.len())
        && key
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
}

fn key_from(value: Option<String>) -> Option<String> {
    let key = value?.trim().trim_matches(|c| c == '"' || c == '\'').to_owned();
    valid_key(&key).then_some(key)
}

pub fn read_key() -> Option<String> {
    key_from(std::env::var("OPENAI_API_KEY").ok())
}

pub fn status() -> Status {
    Status {
        configured: read_key().is_some(),
        model: MODEL,
    }
}

/// Build the exact JSON body. Bounded so the WebView cannot send a whole project or book.
pub fn request_body(ask: &Ask) -> Result<serde_json::Value> {
    let instructions = ask.instructions.trim();
    if instructions.is_empty() || instructions.chars().count() > MAX_INSTRUCTIONS {
        return Err("request");
    }
    if ask.messages.is_empty() || ask.messages.len() > MAX_MESSAGES {
        return Err("request");
    }
    let mut input = Vec::with_capacity(ask.messages.len());
    for m in &ask.messages {
        let text = m.text.trim();
        if text.is_empty() || text.chars().count() > MAX_MESSAGE {
            return Err("request");
        }
        let (role, kind) = match m.role.as_str() {
            "user" => ("user", "input_text"),
            "assistant" => ("assistant", "output_text"),
            _ => return Err("request"),
        };
        input.push(serde_json::json!({
            "role": role,
            "content": [{ "type": kind, "text": text }],
        }));
    }
    if ask.messages.last().map(|m| m.role.as_str()) != Some("user") {
        return Err("request");
    }
    Ok(serde_json::json!({
        "model": MODEL,
        "instructions": instructions,
        "input": input,
        "reasoning": { "effort": "none" },
        "max_output_tokens": 400,
        "store": false,
    }))
}

/// Concatenate `output_text` parts of all assistant messages in a Responses API result.
pub fn reply_text(body: &serde_json::Value) -> Result<String> {
    let mut out = String::new();
    for item in body["output"].as_array().ok_or("format")? {
        if item["type"] != "message" {
            continue;
        }
        for part in item["content"].as_array().into_iter().flatten() {
            if part["type"] == "output_text" {
                if let Some(text) = part["text"].as_str() {
                    out.push_str(text);
                }
            }
        }
    }
    let out = out.trim().to_owned();
    if out.is_empty() {
        return Err(if body["status"] == "incomplete" { "incomplete" } else { "format" });
    }
    Ok(out)
}

pub fn status_error(code: u16) -> &'static str {
    match code {
        401 | 403 => "auth",
        404 => "model",
        429 => "rate",
        400..=499 => "request",
        _ => "server",
    }
}

/// The same daily count as in scripts/ai-daily.mjs: one folder per day, one empty file per question.
/// Creating a file is atomic, so the server and this application never take the same number.
pub const DAILY: u32 = 10;

#[cfg(any(feature = "ai", test))]
fn daily_limit(value: Option<String>) -> u32 {
    match value.as_deref().map(str::trim) {
        None | Some("") => DAILY,
        Some(text) => text.parse().unwrap_or(0), // An unreadable limit must not mean "no limit".
    }
}

#[cfg(any(feature = "ai", test))]
fn take_question(dir: &std::path::Path, limit: u32, day: u64) -> Result<u32> {
    let today = dir.join(day.to_string());
    std::fs::create_dir_all(&today).map_err(|_| "storage")?;
    for old in std::fs::read_dir(dir).map_err(|_| "storage")?.flatten() {
        if old.file_name().to_str().and_then(|n| n.parse::<u64>().ok()).is_some_and(|n| n < day) {
            let _ = std::fs::remove_dir_all(old.path());
        }
    }
    for n in 1..=limit {
        match std::fs::File::create_new(today.join(n.to_string())) {
            Ok(_) => return Ok(n),
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => {}
            Err(_) => return Err("storage"), // No count, no paid question.
        }
    }
    Err("rate")
}

#[cfg(feature = "ai")]
fn take_today() -> Result<u32> {
    let state = std::env::var_os("XDG_STATE_HOME")
        .filter(|v| !v.is_empty())
        .map(std::path::PathBuf::from)
        .or_else(|| std::env::home_dir().map(|home| home.join(".local/state")))
        .ok_or("storage")?;
    let day = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_err(|_| "storage")?
        .as_secs()
        / 86_400;
    take_question(&state.join("bagyt/ai"), daily_limit(std::env::var("BAGYT_AI_DAILY").ok()), day)
}

#[cfg(feature = "ai")]
pub async fn ask(ask: &Ask) -> Result<String> {
    let key = read_key().ok_or("no-key")?;
    let body = request_body(ask)?;
    take_today()?;
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(45))
        .connect_timeout(std::time::Duration::from_secs(10))
        .build()
        .map_err(|_| "network")?;
    let response = client
        .post(ENDPOINT)
        .bearer_auth(key)
        .header("content-type", "application/json")
        .body(serde_json::to_vec(&body).map_err(|_| "request")?)
        .send()
        .await
        .map_err(|e| if e.is_timeout() { "timeout" } else { "network" })?;
    let code = response.status().as_u16();
    let bytes = response.bytes().await.map_err(|_| "network")?;
    if !(200..300).contains(&code) {
        return Err(status_error(code));
    }
    let json: serde_json::Value = serde_json::from_slice(&bytes).map_err(|_| "format")?;
    reply_text(&json)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn msg(role: &str, text: &str) -> Message {
        Message { role: role.into(), text: text.into() }
    }

    #[test]
    fn key_comes_only_from_a_valid_environment_value() {
        let key = "sk-proj-ABCdef_0123456789-xyzXYZ0123456789";
        assert_eq!(key_from(Some(format!("  {key}\n"))).as_deref(), Some(key));
        assert_eq!(key_from(Some(format!("\"{key}\""))).as_deref(), Some(key));
        for bad in ["", "not-a-key", "sk-short", "sk-proj-abc def ghi jkl mno pqr"] {
            assert_eq!(key_from(Some(bad.into())), None, "{bad}");
        }
        assert_eq!(key_from(None), None);
    }

    #[test]
    fn request_is_bounded_and_ends_with_the_learner() {
        let ok = Ask { instructions: "Ты наставник.".into(), messages: vec![msg("user", "Почему?")] };
        let body = request_body(&ok).unwrap();
        assert_eq!(body["model"], MODEL);
        assert_eq!(body["store"], false);
        assert_eq!(body["input"][0]["content"][0]["type"], "input_text");
        let history = Ask {
            instructions: "x".into(),
            messages: vec![msg("user", "a"), msg("assistant", "b"), msg("user", "c")],
        };
        assert_eq!(request_body(&history).unwrap()["input"][1]["content"][0]["type"], "output_text");
        for bad in [
            Ask { instructions: "".into(), messages: vec![msg("user", "a")] },
            Ask { instructions: "x".into(), messages: vec![] },
            Ask { instructions: "x".into(), messages: vec![msg("system", "a")] },
            Ask { instructions: "x".into(), messages: vec![msg("user", "a"), msg("assistant", "b")] },
            Ask { instructions: "x".into(), messages: vec![msg("user", &"я".repeat(MAX_MESSAGE + 1))] },
            Ask { instructions: "x".into(), messages: vec![msg("user", "a"); MAX_MESSAGES + 1] },
        ] {
            assert_eq!(request_body(&bad), Err("request"));
        }
    }

    #[test]
    fn a_day_has_ten_questions_and_the_next_day_starts_again() {
        let dir = tempfile::tempdir().unwrap();
        for n in 1..=DAILY {
            assert_eq!(take_question(dir.path(), DAILY, 20_000), Ok(n));
        }
        assert_eq!(take_question(dir.path(), DAILY, 20_000), Err("rate"));
        assert_eq!(take_question(dir.path(), DAILY, 20_001), Ok(1));
        assert!(!dir.path().join("20000").exists());
        assert_eq!(take_question(dir.path(), 0, 20_001), Err("rate"));
        assert_eq!((daily_limit(None), daily_limit(Some("3".into())), daily_limit(Some("много".into()))), (10, 3, 0));
    }

    #[test]
    fn reply_reads_output_text_and_maps_failures() {
        let body = serde_json::json!({"status":"completed","output":[
            {"type":"reasoning","summary":[]},
            {"type":"message","role":"assistant","content":[{"type":"output_text","text":" Посмотри на ключ. "}]}
        ]});
        assert_eq!(reply_text(&body).unwrap(), "Посмотри на ключ.");
        assert_eq!(reply_text(&serde_json::json!({"output":[]})), Err("format"));
        assert_eq!(reply_text(&serde_json::json!({"status":"incomplete","output":[]})), Err("incomplete"));
        assert_eq!(reply_text(&serde_json::json!({})), Err("format"));
        assert_eq!(status_error(401), "auth");
        assert_eq!(status_error(429), "rate");
        assert_eq!(status_error(404), "model");
        assert_eq!(status_error(503), "server");
    }
}
