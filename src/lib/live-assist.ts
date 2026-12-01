// Live-assist rules for Listen: pace, one answer at a time, duplicate and backchannel guards, reconnect.

export type Pace = "fast" | "balanced" | "relaxed";

/** Minimum gap between two automatic answers. The quiet wait itself is the VAD silence setting. */
export const PACES: { id: Pace; label: string; gapMs: number; hint: string }[] = [
  { id: "fast", label: "Fast", gapMs: 5_000, hint: "Answers quickly, at most every 5 s" },
  { id: "balanced", label: "Balanced", gapMs: 15_000, hint: "Waits for a short pause, at most every 15 s" },
  { id: "relaxed", label: "Relaxed", gapMs: 40_000, hint: "Only after longer pauses, at most every 40 s" },
];
export const PACE_STORAGE = "listen_pace";

/** How long Listen keeps buffering speech while the speech service is unreachable. */
export const RECONNECT_WINDOW_MS = 45_000;
/** Listen stops by itself after this much silence, or after being paused this long. */
export const AUTO_STOP_SILENCE_MS = 5 * 60_000;
export const AUTO_STOP_PAUSED_MS = 30 * 60_000;

const BACKCHANNELS = new Set([
  "yeah", "yes", "yep", "yup", "ok", "okay", "right", "sure", "uh huh", "mm", "mhm", "hmm", "cool", "great",
  "nice", "got it", "i see", "thanks", "thank you", "alright", "all right", "true", "exactly", "perfect",
  "da", "bine", "ok bine", "mersi", "corect", "exact", "aha",
]);

const clean = (t: string) =>
  t
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Short acknowledgements ("yeah", "okay, got it") never trigger an answer. */
export function isBackchannel(text: string): boolean {
  const t = clean(text);
  if (!t) return true;
  if (BACKCHANNELS.has(t)) return true;
  const words = t.split(" ");
  return words.length <= 3 && words.every((w) => BACKCHANNELS.has(w) || ["so", "and", "well", "oh", "uh", "um"].includes(w));
}

const STOP = new Set(["the", "a", "an", "to", "of", "and", "or", "you", "your", "me", "i", "it", "is", "are", "do", "can", "could", "would", "please", "so", "about", "that", "this"]);

function words(text: string): Set<string> {
  return new Set(clean(text).split(" ").filter((w) => w.length > 1 && !STOP.has(w)));
}

/** True when `text` asks (nearly) the same thing as one of the questions already answered. */
export function isRepeatedQuestion(text: string, answered: string[]): boolean {
  const a = words(text);
  if (a.size === 0) return false;
  return answered.some((q) => {
    const b = words(q);
    if (b.size === 0) return false;
    let inter = 0;
    a.forEach((w) => b.has(w) && inter++);
    return inter / (a.size + b.size - inter) >= 0.7;
  });
}

/** Errors worth retrying: no connection, timeouts, server temporarily unavailable. */
export function isRetryableError(err: unknown): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  const m = String((err as any)?.message ?? err).toLowerCase();
  return /network|fetch|timed out|timeout|offline|connection|econn|dns|unreachable|socket|tls|\b50[234]\b|\b429\b/.test(m);
}

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// Whisper-style models invent these on silence, breathing or music.
const ALWAYS_PHANTOM = [
  /^(please )?(like and )?subscribe\b/i,
  /^thanks? (you )?for watching/i,
  /^subtitles? (by|from)\b/i,
  /amara\.org/i,
  /^[\s.♪♫…-]*$/,
];
const SHORT_PHANTOM = /^(thank you( (so|very) much)?|thanks|you|bye|bye-bye|okay|oh|hmm|uh|um)[.!?]*$/i;

/** Seconds of audio in a 16-bit mono WAV blob. */
export const wavSeconds = (blob: Blob, rate = 16000) => Math.max(0, (blob.size - 44) / (rate * 2));

/** True when a transcript is almost certainly invented by the model, not spoken. */
// Writing system of each spoken language Pavleur offers; anything not listed uses Latin letters.
const SCRIPT_OF: Record<string, RegExp> = {
  ru: /\p{Script=Cyrillic}/u, uk: /\p{Script=Cyrillic}/u, el: /\p{Script=Greek}/u,
  ar: /\p{Script=Arabic}/u, he: /\p{Script=Hebrew}/u, hi: /\p{Script=Devanagari}/u, th: /\p{Script=Thai}/u,
  zh: /\p{Script=Han}/u, ja: /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u, ko: /\p{Script=Hangul}/u,
};
const LATIN = /\p{Script=Latin}/u;

/** True when most letters are in another writing system than the chosen spoken language,
 *  e.g. Cyrillic text while Romanian is selected: the model misheard a short clip. */
export function isWrongScript(text: string, language: string): boolean {
  if (!language || language === "auto") return false;
  const letters = [...text].filter((c) => /\p{L}/u.test(c));
  if (letters.length === 0) return false;
  const expected = SCRIPT_OF[language] || LATIN;
  const matching = letters.filter((c) => expected.test(c)).length;
  return matching / letters.length < 0.5;
}

export function isPhantomTranscript(text: string, seconds: number, language = "auto"): boolean {
  const t = text.trim();
  if (ALWAYS_PHANTOM.some((r) => r.test(t))) return true;
  if (isWrongScript(t, language)) return true;
  // A real short "Thank you" happens; one from a clip under 1.2 s, or a long clip with only that, is noise.
  return SHORT_PHANTOM.test(t) && (seconds < 1.2 || seconds > 6);
}
