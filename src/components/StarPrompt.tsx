import { openUrl } from "@tauri-apps/plugin-opener";
import { StarIcon, XIcon } from "lucide-react";
import { useState } from "react";

const KEY = "star_prompt_dismissed";
export const REPO_URL = "https://github.com/aiescu/pavleur";

/** One dismissible "Star it on GitHub" line, shown after the first saved recap and never again after it is closed. */
export const StarPrompt = () => {
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(KEY) === "true";
    } catch {
      return true;
    }
  });
  if (hidden) return null;
  const dismiss = () => {
    setHidden(true);
    try {
      localStorage.setItem(KEY, "true");
    } catch {
      /* storage unavailable */
    }
  };
  return (
    <div className="flex items-center gap-2 rounded-md border border-border/60 px-3 py-2 text-xs text-muted-foreground">
      <StarIcon className="size-3.5 text-primary" aria-hidden="true" />
      <span className="flex-1">
        Like Pavleur?{" "}
        <button
          type="button"
          className="text-primary underline-offset-2 hover:underline"
          onClick={() => {
            void openUrl(REPO_URL);
            dismiss();
          }}
        >
          Star it on GitHub
        </button>
      </span>
      <button type="button" onClick={dismiss} aria-label="Dismiss" className="p-1 hover:text-foreground">
        <XIcon className="size-3.5" />
      </button>
    </div>
  );
};
