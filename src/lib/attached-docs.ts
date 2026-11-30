import { useEffect, useState } from "react";

// Library documents attached to Ask: kept until removed, shared by the composer and the request builder.
const KEY = "ask_attached_docs";
const EVENT = "pavleur:attached-docs";

export function getAttachedDocs(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function setAttachedDocs(ids: string[]): void {
  const unique = [...new Set(ids)];
  try {
    localStorage.setItem(KEY, JSON.stringify(unique));
  } catch {
    /* storage unavailable: attachment lasts for this window only */
  }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: unique }));
}

export function useAttachedDocs(): string[] {
  const [ids, setIds] = useState<string[]>(getAttachedDocs);
  useEffect(() => {
    const on = () => setIds(getAttachedDocs());
    window.addEventListener(EVENT, on);
    window.addEventListener("storage", on);
    return () => {
      window.removeEventListener(EVENT, on);
      window.removeEventListener("storage", on);
    };
  }, []);
  return ids;
}
