import curl2Json from "@bany/curl-to-json";
import { TYPE_PROVIDER } from "@/types";

/** A readable name for a provider id, e.g. "Claude Code (CLI) · haiku" or "Custom · 127.0.0.1:11555". */
export function providerLabel(
  id: string | undefined,
  all: TYPE_PROVIDER[] | undefined,
  variables?: Record<string, string>
): string {
  if (!id) return "Not set";
  const p = all?.find((x) => x.id === id);
  const model = variables?.model?.trim();
  if (p?.cli) return (p.name || id) + (model ? ` · ${model}` : "");
  if (p?.isCustom) {
    try {
      const u = new URL(curl2Json(p.curl)?.url || "");
      return `Custom · ${u.host}`;
    } catch {
      return "Custom provider";
    }
  }
  return p?.name || id;
}
