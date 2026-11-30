import { useBrowserMic } from "@/lib/browser-mic";
import { useMicVAD } from "@ricky0123/vad-react";
import { floatArrayToWav } from "@/lib/utils";
import { useApp } from "@/contexts";

/** Transcribes your own microphone next to the system audio, labelled "Me". Mounted only while Listen runs. */
export const MicTrack = ({ onSegment }: { onSegment: (wav: Blob) => void }) => {
  const { selectedAudioDevices } = useApp();
  const mic = useBrowserMic(selectedAudioDevices?.input?.name);
  return mic.ready ? <MicTrackVad onSegment={onSegment} constraints={mic.constraints} /> : null;
};

const MicTrackVad = ({ onSegment, constraints }: { onSegment: (wav: Blob) => void; constraints: MediaTrackConstraints }) => {
  useMicVAD({
    startOnLoad: true,
    userSpeakingThreshold: 0.6,
    // The VAD library already asks the browser for echo cancellation and noise suppression.
    additionalAudioConstraints: constraints,
    onSpeechEnd: (audio) => onSegment(floatArrayToWav(audio, 16000, "wav")),
  });
  return null;
};
