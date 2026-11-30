import { resolveBrowserMicId } from "@/lib/browser-mic";
import { listen } from "@tauri-apps/api/event";
import { MicIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useApp } from "@/contexts";
import { floatArrayToWav } from "@/lib/utils";

const RATE = 16000;
const MAX_SECONDS = 60;
/** The microphone stays open this long after a press, so the next press records from the first word. */
const WARM_MS = 60_000;

interface Mic {
  stop: () => void;
  /** Chunks are collected only while `recording` is true. */
  recording: boolean;
  chunks: Float32Array[];
  total: number;
  flowing: boolean;
}

/**
 * Push-to-talk: while the shortcut is held, the microphone is recorded; on release the clip is
 * transcribed as your line ("Me") and answered. Works only while Listen runs.
 */
export const PushToTalk = ({ enabled, onSegment }: { enabled: boolean; onSegment: (wav: Blob) => void }) => {
  const { selectedAudioDevices } = useApp();
  const [phase, setPhase] = useState<"idle" | "opening" | "talking">("idle");
  const live = useRef({ enabled, onSegment, micName: selectedAudioDevices?.input?.name });
  live.current = { enabled, onSegment, micName: selectedAudioDevices?.input?.name };
  const micRef = useRef<Mic | null>(null);
  const coolTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const closeMic = () => {
    if (coolTimer.current) clearTimeout(coolTimer.current);
    coolTimer.current = null;
    micRef.current?.stop();
    micRef.current = null;
  };

  useEffect(() => {
    let held = false;

    const openMic = async (): Promise<Mic> => {
      if (micRef.current) return micRef.current;
      const id = await resolveBrowserMicId(live.current.micName);
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, ...(id ? { deviceId: { exact: id } } : {}) },
      });
      const ctx = new AudioContext({ sampleRate: RATE });
      const src = ctx.createMediaStreamSource(stream);
      const node = ctx.createScriptProcessor(2048, 1, 1);
      const mic: Mic = {
        recording: false,
        chunks: [],
        total: 0,
        flowing: false,
        stop: () => {
          node.disconnect();
          src.disconnect();
          stream.getTracks().forEach((t) => t.stop());
          void ctx.close();
        },
      };
      node.onaudioprocess = (e) => {
        if (!mic.flowing) {
          mic.flowing = true;
          if (mic.recording) setPhase("talking");
        }
        if (!mic.recording || mic.total >= RATE * MAX_SECONDS) return;
        const data = new Float32Array(e.inputBuffer.getChannelData(0));
        mic.chunks.push(data);
        mic.total += data.length;
      };
      src.connect(node);
      node.connect(ctx.destination);
      micRef.current = mic;
      return mic;
    };

    const release = () => {
      setPhase("idle");
      const mic = micRef.current;
      if (!mic || !mic.recording) return;
      mic.recording = false;
      const out = new Float32Array(mic.total);
      let o = 0;
      for (const c of mic.chunks) {
        out.set(c, o);
        o += c.length;
      }
      mic.chunks = [];
      mic.total = 0;
      // Ignore taps shorter than 0.4 s.
      if (out.length > RATE * 0.4) live.current.onSegment(floatArrayToWav(out, RATE, "wav"));
      coolTimer.current = setTimeout(closeMic, WARM_MS);
    };

    const press = async () => {
      if (!live.current.enabled) return;
      if (coolTimer.current) clearTimeout(coolTimer.current);
      coolTimer.current = null;
      setPhase(micRef.current?.flowing ? "talking" : "opening");
      const mic = await openMic();
      mic.chunks = [];
      mic.total = 0;
      mic.recording = true;
      if (mic.flowing) setPhase("talking");
      if (!held) release();
    };

    const sub = listen<{ down: boolean }>("push-to-talk", (e) => {
      held = e.payload.down;
      if (held) {
        void press().catch((err) => {
          console.error("Push-to-talk failed:", err);
          setPhase("idle");
        });
      } else release();
    });
    return () => {
      void sub.then((u) => u());
      closeMic();
    };
  }, []);

  // Listen stopped or paused: close the microphone at once.
  useEffect(() => {
    if (!enabled) {
      closeMic();
      setPhase("idle");
    }
  }, [enabled]);

  if (phase === "idle") return null;
  return (
    <div className="ptt-pill" role="status" data-phase={phase}>
      <MicIcon aria-hidden="true" /> {phase === "opening" ? "Opening mic…" : "Talking… release to ask"}
    </div>
  );
};
