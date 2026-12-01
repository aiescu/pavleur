// Language spoken in the conversation, sent to the speech-to-text provider as a hint.
// English unless the user picks another language or Auto.
export const LISTEN_LANGUAGE_STORAGE = "listen_language";

export const LISTEN_LANGUAGES: { code: string; name: string }[] = [
  { code: "auto", name: "Auto (detect)" },
  { code: "en", name: "English" },
  { code: "ar", name: "Arabic" },
  { code: "zh", name: "Chinese" },
  { code: "cs", name: "Czech" },
  { code: "da", name: "Danish" },
  { code: "nl", name: "Dutch" },
  { code: "fi", name: "Finnish" },
  { code: "fr", name: "French" },
  { code: "de", name: "German" },
  { code: "el", name: "Greek" },
  { code: "he", name: "Hebrew" },
  { code: "hi", name: "Hindi" },
  { code: "hu", name: "Hungarian" },
  { code: "id", name: "Indonesian" },
  { code: "it", name: "Italian" },
  { code: "ja", name: "Japanese" },
  { code: "ko", name: "Korean" },
  { code: "no", name: "Norwegian" },
  { code: "pl", name: "Polish" },
  { code: "pt", name: "Portuguese" },
  { code: "ro", name: "Romanian" },
  { code: "ru", name: "Russian" },
  { code: "es", name: "Spanish" },
  { code: "sv", name: "Swedish" },
  { code: "th", name: "Thai" },
  { code: "tr", name: "Turkish" },
  { code: "uk", name: "Ukrainian" },
  { code: "vi", name: "Vietnamese" },
];

export function getListenLanguage(): string {
  try {
    return localStorage.getItem(LISTEN_LANGUAGE_STORAGE) || "en";
  } catch {
    return "en";
  }
}

export function setListenLanguage(code: string): void {
  try {
    localStorage.setItem(LISTEN_LANGUAGE_STORAGE, code);
  } catch {
    /* storage unavailable */
  }
}

/** Language name written in that language, used to tell the model which language to write. */
export const NATIVE_HINT: Record<string, string> = {
  en: "The conversation is in English.", ro: "Conversația este în limba română.", fr: "La conversation est en français.",
  de: "Das Gespräch ist auf Deutsch.", es: "La conversación es en español.", it: "La conversazione è in italiano.",
  pt: "A conversa é em português.", nl: "Het gesprek is in het Nederlands.", pl: "Rozmowa jest po polsku.",
  ru: "Разговор идёт на русском языке.", uk: "Розмова українською мовою.", tr: "Konuşma Türkçe.",
};
