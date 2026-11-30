import { invoke } from "@tauri-apps/api/core";

// Email settings (no password: that is kept by Windows Credential Manager on the Rust side).
export interface EmailSettings {
  enabled: boolean;
  afterMeetings: boolean;
  host: string;
  port: number;
  security: "starttls" | "tls" | "none";
  username: string;
  from: string;
  to: string[];
  subject: string;
  includeSummary: boolean;
  includeNotes: boolean;
  includeTranscript: boolean;
  minMinutes: number;
}

export const EMAIL_STORAGE = "email_settings";
export const DEFAULT_EMAIL_SETTINGS: EmailSettings = {
  enabled: false,
  afterMeetings: true,
  host: "",
  port: 587,
  security: "starttls",
  username: "",
  from: "",
  to: [],
  subject: "{title} · Meeting summary",
  includeSummary: true,
  includeNotes: false,
  includeTranscript: false,
  minMinutes: 2,
};

export function getEmailSettings(): EmailSettings {
  try {
    return { ...DEFAULT_EMAIL_SETTINGS, ...JSON.parse(localStorage.getItem(EMAIL_STORAGE) || "{}") };
  } catch {
    return DEFAULT_EMAIL_SETTINGS;
  }
}

export function saveEmailSettings(s: EmailSettings): void {
  try {
    localStorage.setItem(EMAIL_STORAGE, JSON.stringify(s));
  } catch {
    /* storage unavailable */
  }
}

export const emailReady = (s: EmailSettings) => s.enabled && !!s.host && !!s.from && s.to.some((t) => t.trim());

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Plain Markdown-ish text to simple HTML: headings, bullets, paragraphs. */
function toHtml(text: string): string {
  return text
    .split("\n")
    .map((l) => {
      const t = esc(l);
      if (/^#{1,3}\s/.test(l)) return `<h3 style="margin:16px 0 6px;font-size:15px">${t.replace(/^#{1,3}\s/, "")}</h3>`;
      if (/^\s*[-*]\s/.test(l)) return `<li>${t.replace(/^\s*[-*]\s/, "")}</li>`;
      return t.trim() ? `<p style="margin:4px 0">${t}</p>` : "";
    })
    .join("\n")
    .replace(/(<li>.*<\/li>\n?)+/g, (m) => `<ul style="margin:4px 0 8px 18px;padding:0">${m}</ul>`);
}

export function fillSubject(template: string, title: string, at: number): string {
  return template.replace(/\{title\}/g, title).replace(/\{date\}/g, new Date(at).toLocaleDateString());
}

// At most one email a minute; up to 3 wait in line.
let lastSentAt = 0;
let queue: Promise<unknown> = Promise.resolve();
let waiting = 0;

export async function sendEmail(subject: string, body: string, to?: string[]): Promise<string> {
  const s = getEmailSettings();
  const recipients = (to ?? s.to).filter((t) => t.trim()).slice(0, 5);
  if (!s.host || !s.from) throw new Error("Set up your mail server on the Emails page first");
  if (waiting >= 3) throw new Error("Three emails are already waiting. Try again in a minute.");
  waiting++;
  const run = async () => {
    try {
      const wait = lastSentAt + 60_000 - Date.now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      const html = `<div style="font-family:Segoe UI,Arial,sans-serif;font-size:14px;line-height:1.5;color:#1d2330">${toHtml(body)}<p style="color:#8a93a3;font-size:12px;margin-top:18px">Sent by Pavleur from your own mail account.</p></div>`;
      const res = await invoke<string>("smtp_send", {
        settings: { host: s.host, port: s.port, security: s.security, username: s.username, from: s.from },
        to: recipients,
        subject,
        text: body,
        html,
      });
      lastSentAt = Date.now();
      return res;
    } finally {
      waiting--;
    }
  };
  const p = queue.then(run, run);
  queue = p.catch(() => undefined);
  return p;
}

export interface MeetingForEmail {
  title: string;
  createdAt: number;
  endedAt: number | null;
  recap: string | null;
  notes: string | null;
  lines: { speaker: string; text: string; timestamp: number }[];
}

export function meetingEmailBody(m: MeetingForEmail, s: EmailSettings = getEmailSettings()): string {
  const parts: string[] = [`# ${m.title}`, new Date(m.createdAt).toLocaleString()];
  if (s.includeSummary) parts.push(m.recap?.trim() || "No recap was written for this meeting.");
  if (s.includeNotes && m.notes?.trim()) parts.push(`## My notes\n${m.notes.trim()}`);
  if (s.includeTranscript && m.lines.length) {
    let t = m.lines.map((l) => `${l.speaker === "me" ? "Me" : "Them"}: ${l.text}`).join("\n");
    if (t.length > 60_000) t = t.slice(0, 40_000) + "\n[...]\n" + t.slice(-20_000);
    parts.push(`## Transcript\n${t}`);
  }
  return parts.join("\n\n");
}

/** Called when a Listen session ends. Skips short meetings and does nothing unless set up. */
export async function emailMeetingIfEnabled(m: MeetingForEmail): Promise<void> {
  const s = getEmailSettings();
  if (!emailReady(s) || !s.afterMeetings) return;
  const minutes = ((m.endedAt ?? Date.now()) - m.createdAt) / 60_000;
  if (minutes < s.minMinutes) return;
  await sendEmail(fillSubject(s.subject, m.title, m.createdAt), meetingEmailBody(m, s));
}
