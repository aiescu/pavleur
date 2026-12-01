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
import { useApp } from "@/contexts";

/** Seconds of silence from the capture device before Listen suggests checking it. */
const NO_SOUND_HINT_SECS = 15;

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
  // Windows sends no audio at all from a device nothing plays to (for example the laptop
  // speaker while the call is in headphones), so a long silence usually means the wrong device.
  const [noSound, setNoSound] = useState(false);
  const { selectedAudioDevices } = useApp();
  useEffect(() => {
    if (!showTranscript) return;
    let off: (() => void) | undefined;
    let alive = true;
    let lastSound = Date.now();
    setNoSound(false);
    const timer = setInterval(() => {
      if (Date.now() - lastSound > NO_SOUND_HINT_SECS * 1000) setNoSound(true);
    }, 1000);
    listen<number>("audio-level", (e) => {
      const v = Math.min(1, Math.sqrt(Math.max(0, e.payload)) * 3);
      setLevels((prev) => [...prev.slice(1), v]);
      if (e.payload > 0.003) {
        lastSound = Date.now();
        setNoSound(false);
      }
    }).then((u) => (alive ? (off = u) : u()));
    return () => {
      alive = false;
      off?.();
      clearInterval(timer);
      setNoSound(false);
      setLevels(Array(12).fill(0));
    };
  }, [showTranscript]);
  const followsDefault = selectedAudioDevices.output.id === "default";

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
            {transcript.length === 0 && noSound ? (
              <p className="listen-hint" role="status">
                {followsDefault
                  ? `No sound from your computer for ${NO_SOUND_HINT_SECS} seconds. Is the call playing, and not muted?`
                  : `No sound from ${selectedAudioDevices.output.name || "the chosen device"} for ${NO_SOUND_HINT_SECS} seconds. If the call plays in other headphones or speakers, choose Follow system default in Dashboard, Audio.`}
              </p>
            ) : transcript.length === 0 ? (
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
