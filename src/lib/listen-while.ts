import { EventCallback, listen } from "@tauri-apps/api/event";

/**
 * listen() that cannot leak: if the effect was cleaned up while the listener was still being
 * registered, it is removed at once instead of staying active forever.
 */
export async function listenWhile<T>(
  alive: () => boolean,
  event: string,
  handler: EventCallback<T>
): Promise<(() => void) | undefined> {
  const stop = await listen<T>(event, handler);
  if (!alive()) {
    stop();
    return undefined;
  }
  return stop;
}
