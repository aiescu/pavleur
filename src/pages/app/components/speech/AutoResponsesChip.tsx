import { cn } from "@/lib/utils";
import { RESPONSE_TRIGGERS, ResponseTrigger } from "@/lib/listen-modes";
import { PACES, Pace } from "@/lib/live-assist";
import { ChevronDownIcon, SlidersHorizontalIcon, SparklesIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

interface AutoResponsesChipProps {
  trigger: ResponseTrigger;
  onTriggerChange: (trigger: ResponseTrigger) => void;
  autoRecap: boolean;
  onAutoRecapChange: (value: boolean) => void;
  smartFollowups: boolean;
  onSmartFollowupsChange: (value: boolean) => void;
  onOpenAudioSettings: () => void;
  pace: Pace;
  onPaceChange: (p: Pace) => void;
  micTrack: boolean;
  onMicTrackChange: (v: boolean) => void;
}

const Toggle = ({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint: string }) => (
  <button type="button" role="switch" aria-checked={checked} className="ar-toggle" onClick={() => onChange(!checked)}>
    <span>
      <b>{label}</b>
      <small>{hint}</small>
    </span>
    <i className={cn("ar-switch", checked && "is-on")} aria-hidden="true" />
  </button>
);

/** "Auto responses · On questions" chip; its popover holds when to answer plus the recap and follow-up switches. */
export const AutoResponsesChip = (p: AutoResponsesChipProps) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  const current = RESPONSE_TRIGGERS.find((t) => t.id === p.trigger);

  return (
    <div className="ar-wrap" ref={ref}>
      <button type="button" className="ar-chip" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <SparklesIcon aria-hidden="true" />
        Auto responses · {current?.label}
        <ChevronDownIcon aria-hidden="true" />
      </button>
      {open && (
        <div className="ar-pop" role="dialog" aria-label="Automatic responses">
          <h3>Automatic responses</h3>
          <p>When to answer during the conversation. Answers use the selected mode and the live transcript.</p>
          <div className="ar-options" role="radiogroup">
            {RESPONSE_TRIGGERS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="radio"
                aria-checked={p.trigger === t.id}
                className={cn("ar-option", p.trigger === t.id && "is-active")}
                onClick={() => p.onTriggerChange(t.id)}
              >
                <b>{t.label}</b>
                <small>{t.hint}</small>
              </button>
            ))}
          </div>
          {(p.trigger === "question" || p.trigger === "every") && (
            <>
              <h4 className="ar-sub">Pace</h4>
              <div className="ar-pace" role="radiogroup" aria-label="Pace">
                {PACES.map((x) => (
                  <button
                    key={x.id}
                    type="button"
                    role="radio"
                    aria-checked={p.pace === x.id}
                    className={cn(p.pace === x.id && "is-active")}
                    onClick={() => p.onPaceChange(x.id)}
                  >
                    {x.label}
                  </button>
                ))}
              </div>
              <p className="ar-hint">{PACES.find((x) => x.id === p.pace)?.hint}. Never mid-sentence, one answer at a time, a repeated question is answered once.</p>
            </>
          )}
          <Toggle
            checked={p.autoRecap}
            onChange={p.onAutoRecapChange}
            label="Recap when I stop"
            hint="Summary · decisions · action items, saved to the meeting"
          />
          <Toggle
            checked={p.micTrack}
            onChange={p.onMicTrackChange}
            label="Transcribe my microphone too"
            hint="Your lines appear as Me and never trigger an answer. Use headphones so the call is not picked up twice."
          />
          <Toggle
            checked={p.smartFollowups}
            onChange={p.onSmartFollowupsChange}
            label="Smart follow-ups"
            hint="Up to 4 suggested next questions after each answer"
          />
          <button
            type="button"
            className="ar-link"
            onClick={() => {
              setOpen(false);
              p.onOpenAudioSettings();
            }}
          >
            <SlidersHorizontalIcon aria-hidden="true" /> Audio settings
          </button>
        </div>
      )}
    </div>
  );
};
