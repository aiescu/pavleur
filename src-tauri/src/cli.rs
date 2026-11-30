//! Coding-assistant CLIs (Claude Code, Codex, Gemini CLI, Qwen Code, Ollama) used as the answer engine.
//! The prompt goes in on stdin, the answer comes back as plain text. Tools that could change files are
//! turned off where the CLI allows it, a run is cancelled on request, and a stuck run stops after 10 minutes.

use serde::Serialize;
use std::collections::HashMap;
use std::process::Stdio;
use std::sync::{LazyLock, Mutex};
use std::time::Duration;
use tokio::io::AsyncWriteExt;
use tokio::process::Command;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;
const RUN_LIMIT: Duration = Duration::from_secs(600);

/// Running CLI processes by request id, so Stop can kill them.
static RUNNING: LazyLock<Mutex<HashMap<String, u32>>> = LazyLock::new(|| Mutex::new(HashMap::new()));

#[derive(Serialize, Clone)]
pub struct CliInfo {
    id: String,
    name: String,
    path: String,
    version: String,
}

const KNOWN: [(&str, &str, &str); 5] = [
    ("claude", "Claude Code", "claude"),
    ("codex", "OpenAI Codex", "codex"),
    ("gemini", "Gemini CLI", "gemini"),
    ("qwen", "Qwen Code", "qwen"),
    ("ollama", "Ollama", "ollama"),
];

fn command_for(path: &str) -> Command {
    // npm installs .cmd shims on Windows, which have to run through cmd.exe.
    let lower = path.to_lowercase();
    let mut cmd = if cfg!(windows) && (lower.ends_with(".cmd") || lower.ends_with(".bat")) {
        let mut c = Command::new("cmd");
        c.arg("/C").arg(path);
        c
    } else {
        Command::new(path)
    };
    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);
    cmd.kill_on_drop(true);
    cmd
}

/// Finds an executable on PATH (Windows: also .cmd/.exe shims), the way a terminal would.
async fn which(bin: &str) -> Option<String> {
    let finder = if cfg!(windows) { "where" } else { "which" };
    let mut cmd = Command::new(finder);
    cmd.arg(bin);
    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);
    let out = cmd.output().await.ok()?;
    if !out.status.success() {
        return None;
    }
    let text = String::from_utf8_lossy(&out.stdout);
    let mut paths: Vec<&str> = text.lines().map(|l| l.trim()).filter(|l| !l.is_empty()).collect();
    // Prefer something Windows can launch directly or through cmd.
    paths.sort_by_key(|p| {
        let l = p.to_lowercase();
        if l.ends_with(".exe") { 0 } else if l.ends_with(".cmd") { 1 } else { 2 }
    });
    paths
        .into_iter()
        .find(|p| !cfg!(windows) || [".exe", ".cmd", ".bat"].iter().any(|e| p.to_lowercase().ends_with(e)))
        .map(|p| p.to_string())
}

#[tauri::command]
pub async fn cli_detect() -> Vec<CliInfo> {
    let mut found = Vec::new();
    for (id, name, bin) in KNOWN {
        if let Some(path) = which(bin).await {
            let version = match tokio::time::timeout(Duration::from_secs(10), command_for(&path).arg("--version").output()).await {
                Ok(Ok(o)) => String::from_utf8_lossy(&o.stdout).lines().next().unwrap_or("").trim().to_string(),
                _ => String::new(),
            };
            found.push(CliInfo { id: id.into(), name: name.into(), path, version });
        }
    }
    found
}

fn strip_thinking(text: &str) -> String {
    let mut out = text.to_string();
    while let (Some(a), Some(b)) = (out.find("<think>"), out.find("</think>")) {
        if b < a {
            break;
        }
        out.replace_range(a..b + "</think>".len(), "");
    }
    out.trim().to_string()
}

#[tauri::command]
pub async fn cli_ask(
    id: String,
    model: Option<String>,
    system: String,
    prompt: String,
    request_id: String,
) -> Result<String, String> {
    let bin = KNOWN.iter().find(|k| k.0 == id).map(|k| k.2).ok_or("Unknown CLI")?;
    let path = which(bin).await.ok_or_else(|| format!("{} was not found on PATH", bin))?;
    let model = model.filter(|m| !m.trim().is_empty());
    // The CLI runs as a plain answer engine: keep its replies about the question, not about its tools.
    let system = format!(
        "You are answering inside Pavleur, a chat overlay. Reply with the answer only. Do not use or mention tools, files, memory or your environment.\n\n{}",
        system
    );
    let workdir = std::env::temp_dir().join("pavleur-cli");
    let _ = std::fs::create_dir_all(&workdir);
    let last_msg = workdir.join(format!("{}.txt", request_id.replace(|c: char| !c.is_ascii_alphanumeric(), "")));

    let mut cmd = command_for(&path);
    cmd.current_dir(&workdir);
    let mut stdin_text = prompt.clone();
    match id.as_str() {
        "claude" => {
            cmd.args(["-p", "--output-format", "text", "--no-session-persistence"]);
            cmd.args(["--disallowedTools", "Bash", "Edit", "Write", "NotebookEdit", "WebFetch"]);
            if !system.trim().is_empty() {
                cmd.arg("--append-system-prompt").arg(&system);
            }
            if let Some(m) = &model {
                cmd.arg("--model").arg(m);
            }
        }
        "codex" => {
            cmd.args(["exec", "--skip-git-repo-check", "-s", "read-only", "-o"]).arg(&last_msg);
            if let Some(m) = &model {
                cmd.arg("-m").arg(m);
            }
            cmd.arg("-");
            stdin_text = format!("{}\n\n{}", system, prompt);
        }
        "ollama" => {
            let m = model.clone().ok_or("Pick an Ollama model first (one you pulled)")?;
            cmd.arg("run").arg(m);
            stdin_text = format!("{}\n\n{}", system, prompt);
        }
        _ => {
            // Gemini CLI and Qwen Code answer a prompt piped on stdin in non-interactive mode.
            if let Some(m) = &model {
                cmd.arg("-m").arg(m);
            }
            stdin_text = format!("{}\n\n{}", system, prompt);
        }
    }
    cmd.stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped());
    let mut child = cmd.spawn().map_err(|e| format!("Could not start {}: {}", bin, e))?;
    if let Some(pid) = child.id() {
        RUNNING.lock().unwrap().insert(request_id.clone(), pid);
    }
    if let Some(mut stdin) = child.stdin.take() {
        stdin.write_all(stdin_text.as_bytes()).await.map_err(|e| e.to_string())?;
        drop(stdin);
    }
    let result = tokio::time::timeout(RUN_LIMIT, child.wait_with_output()).await;
    let cancelled = RUNNING.lock().unwrap().remove(&request_id).is_none();
    let output = match result {
        Err(_) => return Err(format!("{} did not answer within 10 minutes and was stopped", bin)),
        Ok(Err(e)) => return Err(e.to_string()),
        Ok(Ok(o)) => o,
    };
    if cancelled {
        return Err("Cancelled".into());
    }
    let stdout = String::from_utf8_lossy(&output.stdout).to_string();
    let stderr = String::from_utf8_lossy(&output.stderr).to_string();
    if !output.status.success() {
        let detail = stderr.lines().rev().find(|l| !l.trim().is_empty()).unwrap_or("").trim().to_string();
        return Err(format!("{} exited with an error{}", bin, if detail.is_empty() { String::new() } else { format!(": {}", detail) }));
    }
    let answer = if id == "codex" {
        let t = std::fs::read_to_string(&last_msg).unwrap_or(stdout);
        let _ = std::fs::remove_file(&last_msg);
        t
    } else {
        stdout
    };
    let answer = strip_thinking(&answer);
    if answer.is_empty() {
        return Err(format!("{} returned an empty answer", bin));
    }
    Ok(answer)
}

#[tauri::command]
pub async fn cli_cancel(request_id: String) -> bool {
    let pid = RUNNING.lock().unwrap().remove(&request_id);
    let Some(pid) = pid else { return false };
    let mut kill = if cfg!(windows) {
        let mut c = Command::new("taskkill");
        c.args(["/PID", &pid.to_string(), "/T", "/F"]);
        c
    } else {
        let mut c = Command::new("kill");
        c.arg(pid.to_string());
        c
    };
    #[cfg(windows)]
    kill.creation_flags(CREATE_NO_WINDOW);
    kill.status().await.map(|s| s.success()).unwrap_or(false)
}
