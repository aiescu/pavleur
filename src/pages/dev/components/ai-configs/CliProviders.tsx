import { Button, Header, Input } from "@/components";
import { UseSettingsReturn } from "@/types";
import { invoke } from "@tauri-apps/api/core";
import { CheckCircle2Icon, FlaskConicalIcon, LoaderIcon, RefreshCwIcon, TerminalIcon, XCircleIcon } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

interface CliInfo {
  id: string;
  name: string;
  path: string;
  version: string;
}

const MODEL_HINTS: Record<string, string> = {
  claude: "Default (CLI decides), or e.g. sonnet, opus, haiku",
  codex: "Default (CLI decides), or e.g. gpt-6-luna",
  gemini: "Default (CLI decides), or e.g. gemini-3-pro",
  qwen: "Default (CLI decides), or e.g. qwen3-coder",
  ollama: "Required: a model you pulled, e.g. llama3.2",
};

/** "Connect a CLI": coding-assistant CLIs found on PATH can answer instead of an API key. */
export const CliProviders = ({ selectedAIProvider, onSetSelectedAIProvider }: UseSettingsReturn) => {
  const [clis, setClis] = useState<CliInfo[] | null>(null);
  const [test, setTest] = useState<Record<string, { state: "run" | "ok" | "err"; text: string }>>({});

  const detect = useCallback(async () => {
    setClis(null);
    try {
      setClis(await invoke<CliInfo[]>("cli_detect"));
    } catch {
      setClis([]);
    }
  }, []);
  useEffect(() => {
    void detect();
  }, [detect]);

  const activeCli = selectedAIProvider?.provider?.startsWith("cli:") ? selectedAIProvider.provider.slice(4) : null;
  const model = activeCli ? selectedAIProvider?.variables?.model || "" : "";

  const runTest = async (cli: CliInfo) => {
    setTest((t) => ({ ...t, [cli.id]: { state: "run", text: "Sending a one-word test…" } }));
    try {
      const reply = await invoke<string>("cli_ask", {
        id: cli.id,
        model: activeCli === cli.id ? model || null : null,
        system: "Reply with exactly one word.",
        prompt: "Reply with the single word: ready",
        requestId: `test${Date.now()}`,
      });
      setTest((t) => ({ ...t, [cli.id]: { state: "ok", text: `Replied: ${reply.slice(0, 80)}` } }));
    } catch (e) {
      setTest((t) => ({ ...t, [cli.id]: { state: "err", text: String(e) } }));
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-end justify-between gap-2">
        <Header
          title="Connect a CLI"
          description="Use a coding assistant you already have (Claude Code, Codex, Gemini CLI, Qwen Code, Ollama) as the answer engine. No API key needed; it runs on your machine with your own login. Text only."
        />
        <Button size="sm" variant="outline" onClick={detect} aria-label="Detect CLIs again">
          <RefreshCwIcon className="h-3.5 w-3.5" /> Refresh
        </Button>
      </div>
      {clis === null ? (
        <p className="text-xs text-muted-foreground flex items-center gap-1.5">
          <LoaderIcon className="h-3.5 w-3.5 animate-spin" /> Looking for installed CLIs…
        </p>
      ) : clis.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          No CLI found on PATH. Install Claude Code, Codex, Gemini CLI, Qwen Code or Ollama, then press Refresh.
        </p>
      ) : (
        <div className="space-y-2">
          {clis.map((cli) => {
            const active = activeCli === cli.id;
            const t = test[cli.id];
            return (
              <div key={cli.id} className={`rounded-lg border p-3 space-y-2 ${active ? "border-primary/60 bg-primary/5" : "border-border"}`}>
                <div className="flex items-center gap-2">
                  <TerminalIcon className="h-4 w-4 text-muted-foreground" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{cli.name}</p>
                    <p className="text-[11px] text-muted-foreground truncate">{cli.version || cli.path}</p>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => runTest(cli)} disabled={t?.state === "run"} title="Send a one-word test">
                    <FlaskConicalIcon className="h-3.5 w-3.5" /> Test
                  </Button>
                  {active ? (
                    <Button size="sm" variant="ghost" onClick={() => onSetSelectedAIProvider({ provider: "", variables: {} })}>
                      Disconnect
                    </Button>
                  ) : (
                    <Button size="sm" onClick={() => onSetSelectedAIProvider({ provider: `cli:${cli.id}`, variables: {} })}>
                      Connect
                    </Button>
                  )}
                </div>
                {active && (
                  <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                    Model (leave empty for the CLI's default)
                  <Input
                    aria-label="Model"
                    placeholder={MODEL_HINTS[cli.id]}
                    value={model}
                    onChange={(v) =>
                      onSetSelectedAIProvider({
                        provider: `cli:${cli.id}`,
                        variables: { model: typeof v === "string" ? v : v.target.value },
                      })
                    }
                  />
                  </label>
                )}
                {t && (
                  <p className={`text-[11px] flex items-center gap-1.5 ${t.state === "err" ? "text-red-400" : "text-muted-foreground"}`}>
                    {t.state === "run" ? <LoaderIcon className="h-3 w-3 animate-spin" /> : t.state === "ok" ? <CheckCircle2Icon className="h-3 w-3 text-green-500" /> : <XCircleIcon className="h-3 w-3" />}
                    {t.text}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
