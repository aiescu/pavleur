// Language spoken in the conversation, sent to the speech-to-text provider as a hint.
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
    return localStorage.getItem(LISTEN_LANGUAGE_STORAGE) || "auto";
  } catch {
    return "auto";
  }
}

export function setListenLanguage(code: string): void {
  try {
    localStorage.setItem(LISTEN_LANGUAGE_STORAGE, code);
  } catch {
    /* storage unavailable */
  }
}
