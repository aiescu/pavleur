import { Input, Switch } from "@/components";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useApp } from "@/contexts";
import { SlidersHorizontalIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";

export const USE_IMAGE_STORAGE = "ask_use_image";
export const REDUCE_MOTION_STORAGE = "reduce_motion";

export const getUseImage = () => {
  try {
    return localStorage.getItem(USE_IMAGE_STORAGE) !== "false";
  } catch {
    return true;
  }
};

/** Applies the Reduce motion setting to this window (both windows read it on load). */
export const applyReduceMotion = (on: boolean) => {
  document.documentElement.classList.toggle("reduce-motion", on);
};

const Row = ({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) => (
  <div className="flex items-center justify-between gap-3">
    <div className="min-w-0">
      <p className="text-xs font-medium">{label}</p>
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
    {children}
  </div>
);

/** Overlay options: model, Use image, Always on top, Reduce motion. */
export const OverlayOptions = () => {
  const { allAiProviders, selectedAIProvider, onSetSelectedAIProvider, customizable, toggleAlwaysOnTop } = useApp();
  const [useImage, setUseImage] = useState(getUseImage);
  const [reduceMotion, setReduceMotion] = useState(() => localStorage.getItem(REDUCE_MOTION_STORAGE) === "true");

  useEffect(() => applyReduceMotion(reduceMotion), [reduceMotion]);

  // CLIs actually installed on this computer (null while checking).
  const [installed, setInstalled] = useState<string[] | null>(null);
  useEffect(() => {
    invoke<{ id: string }[]>("cli_detect")
      .then((list) => setInstalled(list.map((c) => c.id)))
      .catch(() => setInstalled([]));
  }, []);

  const current = allAiProviders.find((p) => p.id === selectedAIProvider.provider);
  // Only providers the user can use: their own templates and the installed CLIs (plus the current one).
  const choices = allAiProviders.filter(
    (p) => p.isCustom || (p.cli && (p.id === current?.id || !!installed?.includes(p.cli)))
  );
  const takesModel = !!current && (!!current.cli || /\{\{MODEL\}\}/.test(current.curl || ""));
  const label = (p: (typeof allAiProviders)[number]) =>
    p.name || p.curl.match(/https?:\/\/([^/\s"']+)/)?.[1] || p.id || "Provider";

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className="overlay-options-btn" aria-label="Overlay options" title="Options">
          <SlidersHorizontalIcon />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 space-y-3">
        <div className="space-y-1.5">
          <p className="text-xs font-medium">Model</p>
          {choices.length === 0 ? (
            <p className="text-[11px] text-muted-foreground">Add a provider or connect a CLI on the Providers page.</p>
          ) : (
            <select
              aria-label="AI provider"
              className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
              value={selectedAIProvider.provider}
              onChange={(e) => onSetSelectedAIProvider({ provider: e.target.value, variables: {} })}
            >
              {!current && <option value="">Choose a provider</option>}
              {choices.map((p) => (
                <option key={p.id} value={p.id}>
                  {label(p)}
                </option>
              ))}
            </select>
          )}
          {takesModel && (
            <Input
              aria-label="Model"
              className="h-8 text-xs"
              placeholder={current?.cli ? "Default model of the CLI" : "Model name"}
              value={selectedAIProvider.variables?.model || ""}
              onChange={(e) =>
                onSetSelectedAIProvider({
                  provider: selectedAIProvider.provider,
                  variables: { ...selectedAIProvider.variables, model: e.target.value },
                })
              }
            />
          )}
        </div>
        <Row label="Use image" hint="Send screenshots and pictures with the question. Turn off for text-only models.">
          <Switch
            aria-label="Use image"
            checked={useImage}
            onCheckedChange={(v) => {
              setUseImage(v);
              localStorage.setItem(USE_IMAGE_STORAGE, String(v));
            }}
          />
        </Row>
        <Row label="Always on top">
          <Switch aria-label="Always on top" checked={customizable.alwaysOnTop.isEnabled} onCheckedChange={(v) => void toggleAlwaysOnTop(v)} />
        </Row>
        <Row label="Reduce motion" hint="No animations in the overlay and dashboard">
          <Switch
            aria-label="Reduce motion"
            checked={reduceMotion}
            onCheckedChange={(v) => {
              setReduceMotion(v);
              localStorage.setItem(REDUCE_MOTION_STORAGE, String(v));
            }}
          />
        </Row>
      </PopoverContent>
    </Popover>
  );
};
