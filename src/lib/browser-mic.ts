import { useEffect, useState } from "react";

/**
 * Pavleur stores the Windows endpoint id of the chosen microphone; the webview needs its own deviceId.
 * Match by name. Falls back to the default microphone (undefined) when no device matches.
 */
export async function resolveBrowserMicId(name?: string): Promise<string | undefined> {
  if (!name) return undefined;
  try {
    const devices = (await navigator.mediaDevices.enumerateDevices()).filter(
      (d) => d.kind === "audioinput" && d.deviceId !== "default" && d.deviceId !== "communications"
    );
    const n = name.trim().toLowerCase();
    const hit = devices.find((d) => d.label.toLowerCase() === n) || devices.find((d) => d.label.toLowerCase().includes(n));
    return hit?.deviceId;
  } catch {
    return undefined;
  }
}

/** Audio constraints for the chosen microphone; `ready` turns true once the name is resolved. */
export function useBrowserMic(name?: string): { ready: boolean; constraints: MediaTrackConstraints } {
  const [state, setState] = useState<{ ready: boolean; id?: string }>({ ready: !name });
  useEffect(() => {
    let alive = true;
    setState({ ready: !name });
    if (name) void resolveBrowserMicId(name).then((id) => alive && setState({ ready: true, id }));
    return () => {
      alive = false;
    };
  }, [name]);
  return { ready: state.ready, constraints: state.id ? { deviceId: { exact: state.id } } : {} };
}
