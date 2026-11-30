import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { Eye, EyeOff, CircleHelp } from "lucide-react";
import { getPlatform } from "@/lib/platform";

export function ScreenShareVisibility({ compact = false }: { compact?: boolean }) {
  const [hidden, setHidden] = useState<boolean>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const supported = getPlatform() === "windows";

  useEffect(() => {
    if (!supported) return;
    let active = true;
    let received = false;
    const subscription = listen<boolean>("screen-share-visibility", event => {
      received = true;
      if (active) { setHidden(event.payload); setError(false); }
    });
    subscription.then(async () => {
      const initial = await invoke<boolean>("screen_share_hidden");
      if (active && !received) setHidden(initial);
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; void subscription.then(stop => stop()).catch(() => {}); };
  }, [supported]);

  if (!supported) return null;
  const Icon = error || hidden === undefined ? CircleHelp : hidden ? EyeOff : Eye;
  const action = error ? "Retry screen-sharing protection" : hidden ? "Show in screen shares" : "Hide from screen shares";
  const status = error ? "Screen-share setting unavailable" : hidden === undefined ? "Checking screen sharing" : hidden ? "Hidden from screen shares" : "Visible in screen shares";
  async function toggle() {
    setBusy(true);
    try {
      const result = await invoke<boolean>("set_screen_share_hidden", { hidden: error || !hidden });
      setHidden(result);
      setError(false);
    } catch { setError(true); }
    finally { setBusy(false); }
  }
  return (
    <button type="button" className={"share-visibility" + (compact ? " compact" : "")}
      disabled={busy || (hidden === undefined && !error)} onClick={toggle}
      title={status + ". " + action} aria-label={action} data-hidden={hidden && !error}>
      <Icon size={16} aria-hidden="true" />{!compact && <span>{status}</span>}
    </button>
  );
}
