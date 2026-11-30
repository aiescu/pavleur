import { cn } from "@/lib/utils";
import { LISTEN_MODES, ListenModeId, TranscriptLine } from "@/lib/listen-modes";
import {
  AudioLinesIcon,
  BriefcaseIcon,
  CodeIcon,
  LanguagesIcon,
  UsersIcon,
  WandSparklesIcon,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";

const MODE_ICONS: Record<string, typeof CodeIcon> = {
  general: WandSparklesIcon,
  interview: BriefcaseIcon,
  coding: CodeIcon,
  translate: LanguagesIcon,
  meeting: UsersIcon,
};

interface ListenModeBarProps {
  mode: ListenModeId;
  onModeChange: (mode: ListenModeId) => void;
  transcript: TranscriptLine[];
  showTranscript: boolean;
}

/** Listen header: one row of mode pills, then a slim live transcript. Settings live in the Auto responses chip. */
export const ListenModeBar = ({ mode, onModeChange, transcript, showTranscript }: ListenModeBarProps) => {
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [transcript.length]);

  // Live input level from the capture loop (0..1 RMS), shown as a small meter
  const [levels, setLevels] = useState<number[]>(() => Array(12).fill(0));
  useEffect(() => {
    if (!showTranscript) return;
    let off: (() => void) | undefined;
    let alive = true;
    listen<number>("audio-level", (e) => {
      const v = Math.min(1, Math.sqrt(Math.max(0, e.payload)) * 3);
      setLevels((prev) => [...prev.slice(1), v]);
    }).then((u) => (alive ? (off = u) : u()));
    return () => {
      alive = false;
      off?.();
      setLevels(Array(12).fill(0));
    };
  }, [showTranscript]);

  return (
    <div className="listen-head">
      <div className="listen-modes" role="tablist" aria-label="Listen mode">
        {LISTEN_MODES.map((m) => {
          const Icon = MODE_ICONS[m.id] || WandSparklesIcon;
          return (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={mode === m.id}
              onClick={() => onModeChange(m.id)}
              className={cn("listen-mode", mode === m.id && "is-active")}
            >
              <Icon aria-hidden="true" />
              {m.name}
            </button>
          );
        })}
      </div>

      {showTranscript && (
        <div className="listen-transcript">
          <div className="listen-label">
            <AudioLinesIcon aria-hidden="true" />
            Transcript · current thread
            <span className="listen-meter" aria-hidden="true">
              {levels.map((v, i) => (
                <i key={i} style={{ transform: `scaleY(${0.15 + v * 0.85})` }} />
              ))}
            </span>
          </div>
          <div className="listen-lines">
            {transcript.length === 0 ? (
              <p className="text-muted-foreground">Listening. Lines appear here as people speak.</p>
            ) : (
              transcript.map((l) => (
                <p key={l.id}>
                  <time>
                    {new Date(l.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </time>
                  <b className={l.speaker === "me" ? "who me" : "who"}>{l.speaker === "me" ? "Me" : "Them"}</b>
                  <span data-no-i18n>{l.text}</span>
                </p>
              ))
            )}
            <div ref={endRef} />
          </div>
        </div>
      )}
    </div>
  );
};
