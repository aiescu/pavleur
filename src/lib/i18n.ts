// Interface language. Translates the app's own UI text (labels, buttons, hints, placeholders, titles)
// from a dictionary of exact English strings, one JSON file per language in src/locales.
// Strings that are not in the dictionary stay in English. User content (transcripts, answers, documents,
// chat messages) is never touched: anything inside [data-no-i18n] is skipped.

export const UI_LANGUAGE_STORAGE = "ui_language";

/** English plus 21 translations. Names are shown in their own language. */
export const UI_LANGUAGES = [
  { code: "en", name: "English" },
  { code: "cs", name: "Čeština" },
  { code: "de", name: "Deutsch" },
  { code: "el", name: "Ελληνικά" },
  { code: "es", name: "Español" },
  { code: "fr", name: "Français" },
  { code: "hi", name: "हिन्दी" },
  { code: "hu", name: "Magyar" },
  { code: "id", name: "Bahasa Indonesia" },
  { code: "it", name: "Italiano" },
  { code: "ja", name: "日本語" },
  { code: "ko", name: "한국어" },
  { code: "nl", name: "Nederlands" },
  { code: "pl", name: "Polski" },
  { code: "pt", name: "Português (Brasil)" },
  { code: "ro", name: "Română" },
  { code: "ru", name: "Русский" },
  { code: "sv", name: "Svenska" },
  { code: "tr", name: "Türkçe" },
  { code: "uk", name: "Українська" },
  { code: "vi", name: "Tiếng Việt" },
  { code: "zh", name: "简体中文" },
] as const;

interface Locale {
  strings: Record<string, string>;
  patterns: Partial<Record<PatternKey, string>>;
}
type PatternKey =
  | "results_one"
  | "results_other"
  | "test_email_wait"
  | "auto_responses"
  | "using_cli"
  | "messages_in_conversation";

// Each language is its own chunk, loaded only when chosen.
const LOADERS = import.meta.glob<Locale>("../locales/*.json", { import: "default" });

let active: Locale | null = null;

const fill = (template: string, values: Record<string, string>) =>
  template.replace(/\{(\w+)\}/g, (all, k) => values[k] ?? all);

// English sentences built around a number or a name, and the template that translates each.
const PATTERNS: [RegExp, (m: RegExpMatchArray, loc: Locale) => string | undefined][] = [
  [/^Auto responses · (.+)$/, (m, loc) => loc.patterns.auto_responses && fill(loc.patterns.auto_responses, { mode: loc.strings[m[1]] ?? m[1] })],
  [/^(\d+) results?, searched on this computer$/, (m, loc) => {
    const t = m[1] === "1" ? loc.patterns.results_one : loc.patterns.results_other;
    return t && fill(t, { n: m[1] });
  }],
  [/^Send test email \((\d+)s\)$/, (m, loc) => loc.patterns.test_email_wait && fill(loc.patterns.test_email_wait, { n: m[1] })],
  [/^Using (.+), connected below\. Pick one here to switch\.$/, (m, loc) => loc.patterns.using_cli && fill(loc.patterns.using_cli, { name: m[1] })],
  [/^(\d+) messages in this conversation$/, (m, loc) => loc.patterns.messages_in_conversation && fill(loc.patterns.messages_in_conversation, { n: m[1] })],
  [/^(\d+) (lines?)$/, (m, loc) => loc.strings[m[2]] && `${m[1]} ${loc.strings[m[2]]}`],
];

export function getUiLanguage(): string {
  try {
    const code = localStorage.getItem(UI_LANGUAGE_STORAGE) || "en";
    return UI_LANGUAGES.some((l) => l.code === code) ? code : "en";
  } catch {
    return "en";
  }
}

export function setUiLanguage(code: string): void {
  try {
    localStorage.setItem(UI_LANGUAGE_STORAGE, code);
  } catch {
    /* storage unavailable */
  }
  location.reload();
}

/** Translate one exact UI string (used for text created outside the DOM, like notices). */
export function t(text: string): string {
  return translate(text) ?? text;
}

function translate(text: string): string | null {
  if (!active) return null;
  const key = text.trim();
  if (!key) return null;
  const hit = active.strings[key];
  if (hit) return text.replace(key, hit);
  for (const [re, fn] of PATTERNS) {
    const m = key.match(re);
    if (m) {
      const out = fn(m, active);
      if (out) return text.replace(key, out);
    }
  }
  return null;
}

const ATTRS = ["placeholder", "title", "aria-label"];
const skip = (el: Element | null) => !!el?.closest("[data-no-i18n], textarea, input, [contenteditable=true], code, pre");

function translateAttrs(e: Element) {
  for (const a of ATTRS) {
    const v = e.getAttribute(a);
    if (v) {
      const out = translate(v);
      if (out !== null && out !== v) e.setAttribute(a, out);
    }
  }
}

function translateNode(node: Node) {
  if (node.nodeType === Node.TEXT_NODE) {
    if (skip(node.parentElement)) return;
    const out = translate(node.nodeValue || "");
    if (out !== null && out !== node.nodeValue) node.nodeValue = out;
    return;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return;
  const el = node as Element;
  if (el.closest("[data-no-i18n]")) return;
  translateAttrs(el);
  // Text inside inputs is user content; their placeholder was handled above.
  if (el.tagName === "TEXTAREA" || el.tagName === "INPUT") return;
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let n = walker.nextNode();
  while (n) {
    if (n.nodeType === Node.ELEMENT_NODE) {
      const e = n as Element;
      if (e.hasAttribute("data-no-i18n")) {
        // Skip this subtree.
        let next: Node | null = e.nextSibling;
        let parent: Node | null = e.parentNode;
        while (!next && parent && parent !== el) {
          next = parent.nextSibling;
          parent = parent.parentNode;
        }
        if (!next) break;
        walker.currentNode = next;
        n = next;
        continue;
      }
      translateAttrs(e);
    } else if (!skip(n.parentElement)) {
      const out = translate(n.nodeValue || "");
      if (out !== null && out !== n.nodeValue) n.nodeValue = out;
    }
    n = walker.nextNode();
  }
}

/** Starts translating this window's UI. Does nothing for English. */
export function startI18n(): void {
  const lang = getUiLanguage();
  document.documentElement.lang = lang;
  // Another window changed the language: reload so both match.
  window.addEventListener("storage", (e) => {
    if (e.key === UI_LANGUAGE_STORAGE) location.reload();
  });
  if (lang === "en") return;
  const load = LOADERS[`../locales/${lang}.json`];
  if (!load) return;
  void load()
    .then((locale) => {
      active = locale;
      const run = () => {
        translateNode(document.body);
        new MutationObserver((records) => {
          for (const r of records) {
            if (r.type === "characterData" || r.type === "attributes") translateNode(r.target);
            else r.addedNodes.forEach(translateNode);
          }
        }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
      };
      if (document.body) run();
      else document.addEventListener("DOMContentLoaded", run);
    })
    .catch(() => {
      /* the language file could not load: stay in English */
    });
}
