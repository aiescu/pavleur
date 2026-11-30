export interface TYPE_PROVIDER {
  id?: string;
  streaming?: boolean;
  responseContentPath?: string;
  isCustom?: boolean;
  curl: string;
  /** Set for coding-assistant CLIs used as the answer engine (claude, codex, gemini, qwen, ollama). */
  cli?: string;
  name?: string;
}
