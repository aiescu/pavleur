import { getListenLanguage, NATIVE_HINT } from "@/lib/listen-language";
import { listenWhile } from "@/lib/listen-while";
import { useEffect, useState, useCallback, useRef } from "react";
import { useGlobalShortcuts } from ".";
import { invoke } from "@tauri-apps/api/core";
import { useApp } from "@/contexts";
import { fetchSTT, fetchAIResponse } from "@/lib/functions";
import {
  DEFAULT_QUICK_ACTIONS,
  DEFAULT_SYSTEM_PROMPT,
  STORAGE_KEYS,
} from "@/config";
import {
  safeLocalStorage,
  generateConversationTitle,
  saveConversation,
  CONVERSATION_SAVE_DEBOUNCE_MS,
  generateConversationId,
  generateMessageId,
} from "@/lib";
import { Message } from "@/types/completion";
import { emailMeetingIfEnabled } from "@/lib/email";
import {
  Pace,
  PACES,
  PACE_STORAGE,
  RECONNECT_WINDOW_MS,
  AUTO_STOP_SILENCE_MS,
  AUTO_STOP_PAUSED_MS,
  isBackchannel,
  isRepeatedQuestion,
  isRetryableError,
  sleep,
 isPhantomTranscript, isWrongScript, wavSeconds } from "@/lib/live-assist";
import {
  LISTEN_MODES,
  ListenModeId,
  ResponseTrigger,
  FOLLOW_UP_INSTRUCTIONS,
  STORAGE as LISTEN_STORAGE,
  TranscriptLine,
  isLikelyQuestion,
  formatTranscript,
} from "@/lib/listen-modes";
import {
  SMART_FOLLOWUPS_STORAGE,
  SMART_FOLLOWUPS_SYSTEM,
  buildFollowupsMessage,
  parseFollowups,
} from "@/lib/listen-modes";
import {
  createMeeting,
  addMeetingLine,
  endMeeting,
  deleteMeetingIfEmpty,
  getMeeting,
  saveMeetingRecap,
  generateMeetingId,
  RECAP_INSTRUCTION,
} from "@/lib/database/meetings.action";

// VAD Configuration interface matching Rust
export interface VadConfig {
  enabled: boolean;
  hop_size: number;
  sensitivity_rms: number;
  peak_threshold: number;
  silence_chunks: number;
  min_speech_chunks: number;
  pre_speech_chunks: number;
  noise_gate_threshold: number;
  max_recording_duration_secs: number;
}

// OPTIMIZED VAD defaults - matches backend exactly for perfect performance
const DEFAULT_VAD_CONFIG: VadConfig = {
  enabled: true,
  hop_size: 1024,
  sensitivity_rms: 0.012, // Much less sensitive - only real speech
  peak_threshold: 0.035, // Higher threshold - filters clicks/noise
  silence_chunks: 45, // ~1.0s of required silence
  min_speech_chunks: 7, // ~0.16s - captures short answers
  pre_speech_chunks: 12, // ~0.27s - enough to catch word start
  noise_gate_threshold: 0.003, // Stronger noise filtering
  max_recording_duration_secs: 180, // 3 minutes default
};

// Chat message interface (reusing from useCompletion)
interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  timestamp: number;
}

// Conversation interface (reusing from useCompletion)
export interface ChatConversation {
  id: string;
  title: string;
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
}

export type useSystemAudioType = ReturnType<typeof useSystemAudio>;

export function useSystemAudio(active = true) {
  const globalShortcuts = useGlobalShortcuts();
  const [isPopoverOpen, setIsPopoverOpen] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isAIProcessing, setIsAIProcessing] = useState(false);
  const [lastTranscription, setLastTranscription] = useState<string>("");
  const [lastAIResponse, setLastAIResponse] = useState<string>("");
  const [error, setError] = useState<string>("");
  const [setupRequired, setSetupRequired] = useState<boolean>(false);
  const [quickActions, setQuickActions] = useState<string[]>([]);
  const [isManagingQuickActions, setIsManagingQuickActions] =
    useState<boolean>(false);
  const [showQuickActions, setShowQuickActions] = useState<boolean>(true);
  const [vadConfig, setVadConfig] = useState<VadConfig>(DEFAULT_VAD_CONFIG);
  const [recordingProgress, setRecordingProgress] = useState<number>(0); // For continuous mode
  const [isContinuousMode, setIsContinuousMode] = useState<boolean>(false);
  const [isRecordingInContinuousMode, setIsRecordingInContinuousMode] =
    useState<boolean>(false);

  const [conversation, setConversation] = useState<ChatConversation>({
    id: "",
    title: "",
    messages: [],
    createdAt: 0,
    updatedAt: 0,
  });

  // Context management states
  const [useSystemPrompt, setUseSystemPrompt] = useState<boolean>(true);
  const [contextContent, setContextContent] = useState<string>("");

  // Listen modes, response trigger and live transcript
  const [listenMode, setListenModeState] = useState<ListenModeId>(() => {
    const saved = safeLocalStorage.getItem(LISTEN_STORAGE.MODE) as ListenModeId | null;
    return saved && LISTEN_MODES.some((m) => m.id === saved) ? saved : "general";
  });
  const [responseTrigger, setResponseTriggerState] = useState<ResponseTrigger>(() => {
    const saved = safeLocalStorage.getItem(LISTEN_STORAGE.TRIGGER) as ResponseTrigger | null;
    return saved && ["question", "every", "manual", "transcribe"].includes(saved)
      ? saved
      : "question";
  });
  const [transcript, setTranscript] = useState<TranscriptLine[]>([]);
  const transcriptRef = useRef<TranscriptLine[]>([]);
  const onTranscriptionRef = useRef<(text: string, speaker?: "them" | "me", ask?: boolean) => Promise<void>>(
    async () => {}
  );

  // Live assist: pace, one answer at a time, reconnect buffer, pause and auto stop.
  const [pace, setPaceState] = useState<Pace>(() => {
    const saved = safeLocalStorage.getItem(PACE_STORAGE) as Pace | null;
    return saved && PACES.some((p) => p.id === saved) ? saved : "balanced";
  });
  const setPace = useCallback((value: Pace) => {
    setPaceState(value);
    safeLocalStorage.setItem(PACE_STORAGE, value);
  }, []);
  const [paused, setPaused] = useState(false);
  // On by default: meeting notes need both sides. Users who turned it off keep that choice.
  const [micTrack, setMicTrackState] = useState<boolean>(() => safeLocalStorage.getItem("listen_mic_track") !== "false");
  const setMicTrack = useCallback((v: boolean) => {
    setMicTrackState(v);
    safeLocalStorage.setItem("listen_mic_track", String(v));
  }, []);
  const [reconnecting, setReconnecting] = useState(false);
  const [notice, setNotice] = useState("");
  const sttChainRef = useRef<Promise<void>>(Promise.resolve());
  const aiBusyRef = useRef(false);
  const pendingAutoRef = useRef(false);
  const autoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastAutoAnswerAtRef = useRef(0);
  const answeredQuestionsRef = useRef<string[]>([]);
  const lastSpeechAtRef = useRef(0);
  const pausedAtRef = useRef(0);
  const runAutoAnswerRef = useRef<() => void>(() => {});

  const setListenMode = useCallback((mode: ListenModeId) => {
    setListenModeState(mode);
    safeLocalStorage.setItem(LISTEN_STORAGE.MODE, mode);
  }, []);
  const setResponseTrigger = useCallback((trigger: ResponseTrigger) => {
    setResponseTriggerState(trigger);
    safeLocalStorage.setItem(LISTEN_STORAGE.TRIGGER, trigger);
  }, []);
  // Each Listen session is saved as a meeting.
  const meetingIdRef = useRef<string | null>(null);
  const [autoRecap, setAutoRecapState] = useState<boolean>(
    () => safeLocalStorage.getItem("listen_auto_recap") !== "false"
  );
  const setAutoRecap = useCallback((value: boolean) => {
    setAutoRecapState(value);
    safeLocalStorage.setItem("listen_auto_recap", String(value));
  }, []);
  const finishMeetingRef = useRef<() => Promise<void>>(async () => {});

  const resetTranscript = useCallback(() => {
    transcriptRef.current = [];
    setTranscript([]);
    setSmartFollowups([]);
  }, []);

  // Smart follow-ups: AI-written suggestions shown under each answer.
  const [smartFollowups, setSmartFollowups] = useState<string[]>([]);
  const [followupsLoading, setFollowupsLoading] = useState(false);
  const [smartFollowupsEnabled, setSmartFollowupsEnabledState] = useState<boolean>(
    () => safeLocalStorage.getItem(SMART_FOLLOWUPS_STORAGE) !== "false"
  );
  const setSmartFollowupsEnabled = useCallback((value: boolean) => {
    setSmartFollowupsEnabledState(value);
    safeLocalStorage.setItem(SMART_FOLLOWUPS_STORAGE, String(value));
    if (!value) setSmartFollowups([]);
  }, []);
  const followupSeqRef = useRef(0);
  const generateFollowupsRef = useRef<(answer: string) => Promise<void>>(async () => {});

  const {
    selectedSttProvider,
    allSttProviders,
    selectedAIProvider,
    allAiProviders,
    systemPrompt,
    selectedAudioDevices,
  } = useApp();
  const abortControllerRef = useRef<AbortController | null>(null);
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const isSavingRef = useRef<boolean>(false);
  const scrollAreaRef = useRef<HTMLDivElement>(null);

  // Load context settings and VAD config from localStorage on mount
  useEffect(() => {
    const savedContext = safeLocalStorage.getItem(
      STORAGE_KEYS.SYSTEM_AUDIO_CONTEXT
    );
    if (savedContext) {
      try {
        const parsed = JSON.parse(savedContext);
        setUseSystemPrompt(parsed.useSystemPrompt ?? true);
        setContextContent(parsed.contextContent ?? "");
      } catch (error) {
        console.error("Failed to load system audio context:", error);
      }
    }

    // Load VAD config
    const savedVadConfig = safeLocalStorage.getItem("vad_config");
    if (savedVadConfig) {
      try {
        const parsed = JSON.parse(savedVadConfig);
        setVadConfig(parsed);
      } catch (error) {
        console.error("Failed to load VAD config:", error);
      }
    }
  }, []);

  // Load quick actions from localStorage on mount
  useEffect(() => {
    const savedActions = safeLocalStorage.getItem(
      STORAGE_KEYS.SYSTEM_AUDIO_QUICK_ACTIONS
    );
    if (savedActions) {
      try {
        const parsed = JSON.parse(savedActions);
        setQuickActions(parsed);
      } catch (error) {
        console.error("Failed to load quick actions:", error);
        setQuickActions(DEFAULT_QUICK_ACTIONS);
      }
    } else {
      setQuickActions(DEFAULT_QUICK_ACTIONS);
    }
  }, []);

  // Handle continuous recording progress events AND error events
  useEffect(() => {
    let disposed = false;
    let progressUnlisten: (() => void) | undefined;
    let startUnlisten: (() => void) | undefined;
    let stopUnlisten: (() => void) | undefined;
    let errorUnlisten: (() => void) | undefined;
    let discardedUnlisten: (() => void) | undefined;

    const setupContinuousListeners = async () => {
      try {
        // Progress updates (every second)
        progressUnlisten = await listenWhile(() => !disposed, "recording-progress", (event) => {
          const seconds = event.payload as number;
          setRecordingProgress(seconds);
        });

        // Recording started
        startUnlisten = await listenWhile(() => !disposed, "continuous-recording-start", () => {
          setRecordingProgress(0);
          setIsRecordingInContinuousMode(true);
        });

        // Recording stopped
        stopUnlisten = await listenWhile(() => !disposed, "continuous-recording-stopped", () => {
          setRecordingProgress(0);
          setIsRecordingInContinuousMode(false);
        });

        // Audio encoding errors
        errorUnlisten = await listenWhile(() => !disposed, "audio-encoding-error", (event) => {
          const errorMsg = event.payload as string;
          console.error("Audio encoding error:", errorMsg);
          setError(`Failed to process audio: ${errorMsg}`);
          setIsProcessing(false);
          setIsAIProcessing(false);
          setIsRecordingInContinuousMode(false);
        });

        // Speech discarded (too short)
        discardedUnlisten = await listenWhile(() => !disposed, "speech-discarded", (event) => {
          const reason = event.payload as string;
          console.log("Speech discarded:", reason);
          // Don't show error - this is expected behavior
        });
      } catch (err) {
        console.error("Failed to setup continuous recording listeners:", err);
      }
    };

    setupContinuousListeners();

    return () => {
      disposed = true;
      if (progressUnlisten) progressUnlisten();
      if (startUnlisten) startUnlisten();
      if (stopUnlisten) stopUnlisten();
      if (errorUnlisten) errorUnlisten();
      if (discardedUnlisten) discardedUnlisten();
    };
  }, []);

  // Transcribes one speech segment, in order with all others. "them" = system audio, "me" = microphone.
  const enqueueSegmentRef = useRef<(audioBlob: Blob, speaker: "them" | "me", ask?: boolean) => void>(() => {});
  enqueueSegmentRef.current = (audioBlob: Blob, speaker: "them" | "me", ask = false) => {
    void (async () => {
      const { selectedSttProvider, allSttProviders } = liveRef.current;
            if (!selectedSttProvider.provider) {
              setError("No speech provider selected.");
              return;
            }

            const providerConfig = allSttProviders.find(
              (p) => p.id === selectedSttProvider.provider
            );

            if (!providerConfig) {
              setError("Speech provider config not found.");
              return;
            }

            lastSpeechAtRef.current = Date.now();
            // Segments are transcribed one at a time, in the order they were spoken. While the speech
            // service is unreachable they wait here (up to 45 s) and are sent once it answers again.
            const segment = async () => {
              setIsProcessing(true);
              const startedAt = Date.now();
              let attempt = 0;
              try {
                for (;;) {
                  try {
                    let transcription = await Promise.race([
                      fetchSTT({
                        provider: providerConfig,
                        selectedProvider: selectedSttProvider,
                        audio: audioBlob,
                      }),
                      new Promise<string>((_, reject) =>
                        setTimeout(() => reject(new Error("Speech transcription timed out (30s)")), 30000)
                      ),
                    ]);
                    setReconnecting(false);
                    // Wrong alphabet for the chosen language (Cyrillic while Romanian is set): ask once more,
                    // telling the model the language in that language. Dropped only if it is still wrong.
                    const lang = getListenLanguage();
                    if (transcription.trim() && isWrongScript(transcription, lang)) {
                      const retry = await fetchSTT({
                        provider: providerConfig,
                        selectedProvider: selectedSttProvider,
                        audio: audioBlob,
                        promptHint: NATIVE_HINT[lang] || `Language: ${lang}.`,
                      }).catch(() => "");
                      if (retry.trim() && !isWrongScript(retry, lang)) transcription = retry;
                    }
                    // Drop lines the model invented from noise ("Thank you.", "Thanks for watching").
                    if (transcription.trim() && !isPhantomTranscript(transcription, wavSeconds(audioBlob), getListenLanguage())) {
                      setLastTranscription(transcription);
                      setError("");
                      // Always use the latest settings (mode, trigger, prompt).
                      await onTranscriptionRef.current(transcription.trim(), speaker, ask);
                    }
                    return;
                  } catch (sttError: any) {
                    if (isRetryableError(sttError) && Date.now() - startedAt < RECONNECT_WINDOW_MS) {
                      console.warn("STT retry", attempt + 1, String(sttError?.message ?? sttError));
                      setReconnecting(true);
                      attempt += 1;
                      await sleep(attempt === 1 ? 300 : Math.min(1500 * attempt, 4000));
                      continue;
                    }
                    setReconnecting(false);
                    console.error("STT Error:", sttError);
                    setError(
                      isRetryableError(sttError)
                        ? "The speech service did not answer for 45 seconds. That part of the conversation was not transcribed."
                        : sttError.message || "Failed to transcribe audio"
                    );
                    setIsPopoverOpen(true);
                    return;
                  }
                }
              } finally {
                setIsProcessing(false);
              }
            };
      sttChainRef.current = sttChainRef.current.then(segment, segment);
    })();
  };
  const addMicSegment = useCallback((audioBlob: Blob) => {
    if (liveRef.current.capturing) enqueueSegmentRef.current(audioBlob, "me");
  }, []);
  const addPushToTalkSegment = useCallback((audioBlob: Blob) => {
    if (liveRef.current.capturing) enqueueSegmentRef.current(audioBlob, "me", true);
  }, []);

  // Handle single speech detection event (both VAD and continuous modes).
  // Registered once; current values come from refs so no segment is lost during a re-register.
  const liveRef = useRef({ capturing, selectedSttProvider, allSttProviders });
  liveRef.current = { capturing, selectedSttProvider, allSttProviders };
  useEffect(() => {
    let disposed = false;
    let speechUnlisten: (() => void) | undefined;

    const setupEventListener = async () => {
      try {
        speechUnlisten = await listenWhile(() => !disposed, "speech-detected", async (event) => {
          try {
            if (!liveRef.current.capturing) return;

            const base64Audio = event.payload as string;
            // Convert to blob
            const binaryString = atob(base64Audio);
            const bytes = new Uint8Array(binaryString.length);
            for (let i = 0; i < binaryString.length; i++) {
              bytes[i] = binaryString.charCodeAt(i);
            }
            const audioBlob = new Blob([bytes], { type: "audio/wav" });

            enqueueSegmentRef.current(audioBlob, "them");
          } catch (err) {
            setError("Failed to process speech");
          }
        });
      } catch (err) {
        setError("Failed to setup speech listener");
      }
    };

    setupEventListener();

    return () => {
      disposed = true;
      if (speechUnlisten) speechUnlisten();
    };
  }, []);

  // Context management functions
  const saveContextSettings = useCallback(
    (usePrompt: boolean, content: string) => {
      try {
        const contextSettings = {
          useSystemPrompt: usePrompt,
          contextContent: content,
        };
        safeLocalStorage.setItem(
          STORAGE_KEYS.SYSTEM_AUDIO_CONTEXT,
          JSON.stringify(contextSettings)
        );
      } catch (error) {
        console.error("Failed to save context settings:", error);
      }
    },
    []
  );

  const updateUseSystemPrompt = useCallback(
    (value: boolean) => {
      setUseSystemPrompt(value);
      saveContextSettings(value, contextContent);
    },
    [contextContent, saveContextSettings]
  );

  const updateContextContent = useCallback(
    (content: string) => {
      setContextContent(content);
      saveContextSettings(useSystemPrompt, content);
    },
    [useSystemPrompt, saveContextSettings]
  );

  // Quick actions management
  const saveQuickActions = useCallback((actions: string[]) => {
    try {
      safeLocalStorage.setItem(
        STORAGE_KEYS.SYSTEM_AUDIO_QUICK_ACTIONS,
        JSON.stringify(actions)
      );
    } catch (error) {
      console.error("Failed to save quick actions:", error);
    }
  }, []);

  const addQuickAction = useCallback(
    (action: string) => {
      if (action && !quickActions.includes(action)) {
        const newActions = [...quickActions, action];
        setQuickActions(newActions);
        saveQuickActions(newActions);
      }
    },
    [quickActions, saveQuickActions]
  );

  const removeQuickAction = useCallback(
    (action: string) => {
      const newActions = quickActions.filter((a) => a !== action);
      setQuickActions(newActions);
      saveQuickActions(newActions);
    },
    [quickActions, saveQuickActions]
  );

  const handleQuickActionClick = async (action: string) => {
    setError("");
    const instruction = FOLLOW_UP_INSTRUCTIONS[action] || action;
    await answerFromTranscript(instruction, action);
  };

  // Start continuous recording manually
  const startContinuousRecording = useCallback(async () => {
    try {
      setRecordingProgress(0);
      setError("");

      const deviceId =
        selectedAudioDevices.output.id !== "default"
          ? selectedAudioDevices.output.id
          : null;

      // Start a new continuous recording session
      await invoke<string>("start_system_audio_capture", {
        vadConfig: vadConfig,
        deviceId: deviceId,
      });
    } catch (err) {
      console.error("Failed to start continuous recording:", err);
      setError(`Failed to start recording: ${err}`);
    }
  }, [vadConfig, selectedAudioDevices.output.id]);

  // Ignore current recording (stop without transcription)
  const ignoreContinuousRecording = useCallback(async () => {
    try {
      if (!isContinuousMode || !isRecordingInContinuousMode) return;

      // Stop the capture without processing
      await invoke<string>("stop_system_audio_capture");

      // Reset states
      setRecordingProgress(0);
      setIsProcessing(false);
      setIsRecordingInContinuousMode(false);
    } catch (err) {
      console.error("Failed to ignore recording:", err);
      setError(`Failed to ignore recording: ${err}`);
    }
  }, [isContinuousMode, isRecordingInContinuousMode]);

  // AI Processing function
  const processWithAI = useCallback(
    async (
      transcription: string,
      prompt: string,
      previousMessages: Message[],
      displayText?: string
    ) => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }

      abortControllerRef.current = new AbortController();

      try {
        aiBusyRef.current = true;
        setIsAIProcessing(true);
        setLastAIResponse("");
        followupSeqRef.current += 1;
        setSmartFollowups([]);
        setFollowupsLoading(false);
        setError("");

        let fullResponse = "";

        if (!selectedAIProvider.provider) {
          setError("No AI provider selected.");
          return;
        }

        const provider = allAiProviders.find(
          (p) => p.id === selectedAIProvider.provider
        );
        if (!provider) {
          setError("AI provider config not found.");
          return;
        }

        try {
          for await (const chunk of fetchAIResponse({
            provider: provider,
            selectedProvider: selectedAIProvider,
            systemPrompt: prompt,
            history: previousMessages,
            userMessage: transcription,
            imagesBase64: [],
          })) {
            fullResponse += chunk;
            setLastAIResponse((prev) => prev + chunk);
          }
        } catch (aiError: any) {
          setError(aiError.message || "Failed to get AI response");
        }

        if (fullResponse && !fullResponse.startsWith("API request failed")) {
          void generateFollowupsRef.current(fullResponse);
        }

        if (fullResponse) {
          const timestamp = Date.now();
          setConversation((prev) => ({
            ...prev,
            messages: [
              {
                id: generateMessageId("user", timestamp),
                role: "user" as const,
                content: displayText ?? transcription,
                timestamp,
              },
              {
                id: generateMessageId("assistant", timestamp + 1),
                role: "assistant" as const,
                content: fullResponse,
                timestamp: timestamp + 1,
              },
              ...prev.messages,
            ],
            updatedAt: timestamp,
            title:
              prev.title ||
              generateConversationTitle(displayText ?? transcription),
          }));
        }
      } catch (err) {
        setError("Failed to get AI response");
      } finally {
        aiBusyRef.current = false;
        setIsAIProcessing(false);
        // One answer at a time: a trigger that came in meanwhile is answered now (respecting pace).
        if (pendingAutoRef.current) runAutoAnswerRef.current();
      }
    },
    [selectedAIProvider, allAiProviders, conversation.messages]
  );

  // Written after every answer; a newer answer cancels older suggestions.
  generateFollowupsRef.current = async (answer: string) => {
    if (!smartFollowupsEnabled) return;
    const seq = ++followupSeqRef.current;
    try {
      const provider = allAiProviders.find((p) => p.id === selectedAIProvider.provider);
      if (!provider) return;
      setFollowupsLoading(true);
      let text = "";
      for await (const chunk of fetchAIResponse({
        provider: provider,
        selectedProvider: selectedAIProvider,
        systemPrompt: SMART_FOLLOWUPS_SYSTEM,
        history: [],
        userMessage: buildFollowupsMessage(formatTranscript(transcriptRef.current, 3000), answer),
        imagesBase64: [],
      })) {
        if (seq !== followupSeqRef.current) return;
        text += chunk;
      }
      if (seq !== followupSeqRef.current || text.startsWith("API request failed")) return;
      setSmartFollowups(parseFollowups(text));
    } catch (err) {
      console.error("Failed to suggest follow-ups:", err);
    } finally {
      if (seq === followupSeqRef.current) setFollowupsLoading(false);
    }
  };

  // Prompt for the selected Listen mode. General keeps the user's own system prompt.
  const getModePrompt = useCallback(() => {
    const basePrompt = useSystemPrompt
      ? systemPrompt || DEFAULT_SYSTEM_PROMPT
      : contextContent || DEFAULT_SYSTEM_PROMPT;
    const mode = LISTEN_MODES.find((m) => m.id === listenMode);
    if (!mode || !mode.prompt) return basePrompt;
    const background =
      !useSystemPrompt && contextContent.trim()
        ? `\n\nBackground from the user (use it, never invent beyond it):\n${contextContent.trim()}`
        : "";
    return mode.prompt + background;
  }, [useSystemPrompt, systemPrompt, contextContent, listenMode]);

  // Ask the AI about the live transcript, optionally with an instruction (follow-up chips).
  const answerFromTranscript = useCallback(
    async (instruction?: string, label?: string) => {
      const lines = transcriptRef.current;
      const text = formatTranscript(lines);
      const userMessage = text
        ? `Live conversation transcript (oldest first):\n${text}\n\n${
            instruction ||
            "Respond to the latest line, following your instructions."
          }`
        : instruction || "Help me with this conversation.";
      const display =
        label || lines[lines.length - 1]?.text || instruction || "";
      await processWithAI(userMessage, getModePrompt(), [], display);
    },
    [processWithAI, getModePrompt]
  );

  // A suggestion chip was clicked: answer it with the live transcript as context.
  const askFollowup = useCallback(
    (suggestion: string) =>
      answerFromTranscript(
        `The user asks: "${suggestion}". Answer that request directly, using the conversation above.`,
        suggestion
      ),
    [answerFromTranscript]
  );

  // Called for every finished speech segment, with the latest settings.
  onTranscriptionRef.current = async (text: string, speaker: "them" | "me" = "them", ask = false) => {
    const now = Date.now();
    const line: TranscriptLine = {
      id: generateMessageId("user", now),
      text,
      timestamp: now,
      speaker,
    };
    transcriptRef.current = [...transcriptRef.current, line];
    setTranscript(transcriptRef.current);
    // Persist the line before any AI call, so it is never lost.
    if (meetingIdRef.current) {
      try {
        await addMeetingLine({ ...line, meetingId: meetingIdRef.current });
      } catch (err) {
        console.error("Failed to save transcript line:", err);
      }
    }

    if (responseTrigger === "transcribe") return;
    // Push-to-talk: you asked out loud on purpose, so it is answered right away.
    if (ask) {
      await answerFromTranscript();
      return;
    }
    if (speaker === "me") return;
    // Push-to-record segments are sent on purpose: answer them in every mode except Transcription only.
    if (!vadConfig.enabled) {
      await answerFromTranscript();
      return;
    }
    if (responseTrigger === "manual") return;
    if (isBackchannel(text)) return;
    if (responseTrigger === "question") {
      if (!isLikelyQuestion(text)) return;
      // A repeated question is answered once.
      if (isRepeatedQuestion(text, answeredQuestionsRef.current)) return;
      answeredQuestionsRef.current = [...answeredQuestionsRef.current.slice(-19), text];
    }
    pendingAutoRef.current = true;
    runAutoAnswerRef.current();
  };

  // Answers queued triggers one at a time, never sooner than the pace allows.
  runAutoAnswerRef.current = () => {
    if (!pendingAutoRef.current || aiBusyRef.current) return;
    const gap = PACES.find((p) => p.id === pace)?.gapMs ?? 15_000;
    const wait = lastAutoAnswerAtRef.current + gap - Date.now();
    if (wait > 0) {
      if (!autoTimerRef.current)
        autoTimerRef.current = setTimeout(() => {
          autoTimerRef.current = null;
          runAutoAnswerRef.current();
        }, wait);
      return;
    }
    pendingAutoRef.current = false;
    lastAutoAnswerAtRef.current = Date.now();
    void answerFromTranscript();
  };

  // Close the meeting: drop it if nothing was said, otherwise optionally write a recap.
  finishMeetingRef.current = async () => {
    const id = meetingIdRef.current;
    meetingIdRef.current = null;
    if (!id) return;
    try {
      await endMeeting(id);
      if (await deleteMeetingIfEmpty(id)) return;
      // Transcription only means no AI requests at all; Summarize stays available on the meeting page.
      if (autoRecap && responseTrigger !== "transcribe") {
        const meeting = await getMeeting(id);
        const provider = allAiProviders.find((p) => p.id === selectedAIProvider.provider);
        if (meeting && meeting.lines.length > 0 && provider) {
          const text = formatTranscript(
            meeting.lines.map((l) => ({ ...l })),
            24000
          );
          let recap = "";
          for await (const chunk of fetchAIResponse({
            provider,
            selectedProvider: selectedAIProvider,
            systemPrompt: "You write accurate, concise meeting recaps.",
            history: [],
            userMessage: `Meeting transcript (oldest first):\n${text}\n\n${RECAP_INSTRUCTION}`,
            imagesBase64: [],
          })) {
            recap += chunk;
          }
          if (recap.trim() && !recap.startsWith("API request failed")) {
            await saveMeetingRecap(id, recap.trim());
          }
        }
      }
      // Summary email from the user's own mail account, if they turned it on.
      const finished = await getMeeting(id);
      if (finished) {
        try {
          await emailMeetingIfEnabled(finished);
        } catch (err) {
          setNotice(`Meeting saved, but the summary email failed: ${String(err)}`);
        }
      }
    } catch (err) {
      console.error("Failed to finish meeting:", err);
    }
  };

  const generateNow = useCallback(async () => {
    if (isAIProcessing) return;
    await answerFromTranscript();
  }, [answerFromTranscript, isAIProcessing]);

  const startCapture = useCallback(async () => {
    try {
      setError("");

      const hasAccess = await invoke<boolean>("check_system_audio_access");
      if (!hasAccess) {
        setSetupRequired(true);
        setIsPopoverOpen(true);
        return;
      }

      const isContinuous = !vadConfig.enabled;

      // Set up conversation
      resetTranscript();
      answeredQuestionsRef.current = [];
      pendingAutoRef.current = false;
      lastAutoAnswerAtRef.current = 0;
      lastSpeechAtRef.current = Date.now();
      setPaused(false);
      setReconnecting(false);
      setNotice("");
      if (meetingIdRef.current) await finishMeetingRef.current();
      const meetingId = generateMeetingId();
      try {
        await createMeeting(meetingId, listenMode);
        meetingIdRef.current = meetingId;
      } catch (err) {
        console.error("Failed to create meeting:", err);
      }
      const conversationId = generateConversationId("sysaudio");
      setConversation({
        id: conversationId,
        title: "",
        messages: [],
        createdAt: 0,
        updatedAt: 0,
      });

      setCapturing(true);
      setIsPopoverOpen(true);
      setIsContinuousMode(isContinuous);
      setRecordingProgress(0);

      // If continuous mode
      if (isContinuous) {
        setIsRecordingInContinuousMode(false);
        return;
      }

      // VAD mode: Start recording immediately
      // Stop any existing capture
      await invoke<string>("stop_system_audio_capture");

      const deviceId =
        selectedAudioDevices.output.id !== "default"
          ? selectedAudioDevices.output.id
          : null;

      // Start capture with VAD config
      await invoke<string>("start_system_audio_capture", {
        vadConfig: vadConfig,
        deviceId: deviceId,
      });
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      setError(errorMessage);
      setIsPopoverOpen(true);
    }
  }, [vadConfig, selectedAudioDevices.output.id, resetTranscript, listenMode]);

  const stopCapture = useCallback(async () => {
    try {
      // Abort any ongoing AI requests
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }

      // Stop the audio capture, keeping the sentence that was still being spoken.
      await invoke<string>("stop_system_audio_capture", { flush: true });
      if (autoTimerRef.current) clearTimeout(autoTimerRef.current);
      autoTimerRef.current = null;
      pendingAutoRef.current = false;
      setPaused(false);
      // Save the meeting (and its recap) once the last segments are transcribed.
      void Promise.race([sttChainRef.current, sleep(RECONNECT_WINDOW_MS + 15_000)]).then(() =>
        finishMeetingRef.current()
      );

      // Reset ALL states
      setCapturing(false);
      setIsProcessing(false);
      setIsAIProcessing(false);
      setIsContinuousMode(false);
      setIsRecordingInContinuousMode(false);
      setRecordingProgress(0);
      setLastTranscription("");
      setLastAIResponse("");
      setError("");
      setIsPopoverOpen(false);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      setError(`Failed to stop capture: ${errorMessage}`);
      console.error("Stop capture error:", err);
    }
  }, []);

  // Pause frees the audio device but keeps the meeting open; Resume continues the same meeting.
  const pauseCapture = useCallback(async () => {
    if (!capturing || paused) return;
    await invoke<string>("stop_system_audio_capture", { flush: true });
    pausedAtRef.current = Date.now();
    setPaused(true);
  }, [capturing, paused]);

  const resumeCapture = useCallback(async () => {
    if (!capturing || !paused) return;
    setPaused(false);
    setNotice("");
    lastSpeechAtRef.current = Date.now();
    if (!vadConfig.enabled) return;
    const deviceId =
      selectedAudioDevices.output.id !== "default" ? selectedAudioDevices.output.id : null;
    await invoke<string>("start_system_audio_capture", { vadConfig, deviceId });
  }, [capturing, paused, vadConfig, selectedAudioDevices.output.id]);

  // Safety stops: 5 minutes of silence, or a pause longer than 30 minutes, end the session.
  useEffect(() => {
    if (!capturing) return;
    const timer = setInterval(() => {
      const now = Date.now();
      // An empty session is dropped on stop, so only mention the meeting when it has lines.
      const saved = transcriptRef.current.length > 0 ? " The meeting is saved." : "";
      if (paused && now - pausedAtRef.current > AUTO_STOP_PAUSED_MS) {
        void stopCapture().then(() => setNotice("Stopped after 30 minutes paused." + saved));
      } else if (!paused && vadConfig.enabled && now - lastSpeechAtRef.current > AUTO_STOP_SILENCE_MS) {
        void stopCapture().then(() => setNotice("Stopped after 5 minutes of silence." + saved));
      }
    }, 15_000);
    return () => clearInterval(timer);
  }, [capturing, paused, vadConfig.enabled, stopCapture]);

  // Manual stop for continuous recording
  const manualStopAndSend = useCallback(async () => {
    try {
      if (!isContinuousMode) {
        console.warn("Not in continuous mode");
        return;
      }

      // Show processing state immediately
      setIsProcessing(true);

      // Trigger manual stop event
      await invoke("manual_stop_continuous");
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      setError(`Failed to manually stop: ${errorMessage}`);
      setIsProcessing(false); // Clear processing state on error
      console.error("Manual stop error:", err);
    }
  }, [isContinuousMode]);

  const handleSetup = useCallback(async () => {
    try {
      const platform = navigator.platform.toLowerCase();

      if (platform.includes("mac") || platform.includes("win")) {
        await invoke("request_system_audio_access");
      }

      // Delay to give the user time to grant permissions in the system dialog.
      await new Promise((resolve) => setTimeout(resolve, 3000));

      const hasAccess = await invoke<boolean>("check_system_audio_access");
      if (hasAccess) {
        setSetupRequired(false);
        await startCapture();
      } else {
        setSetupRequired(true);
        setError("Permission not granted. Please try the manual steps.");
      }
    } catch (err) {
      setError("Failed to request access. Please try the manual steps below.");
      setSetupRequired(true);
    }
  }, [startCapture]);

  useEffect(() => {
    const shouldOpenPopover =
      capturing ||
      setupRequired ||
      isAIProcessing ||
      !!lastAIResponse ||
      !!error;
    setIsPopoverOpen(shouldOpenPopover);
  }, [
    capturing,
    setupRequired,
    isAIProcessing,
    lastAIResponse,
    error,
  ]);

  useEffect(() => {
    globalShortcuts.registerSystemAudioCallback(async () => {
      if (capturing) {
        await stopCapture();
      } else {
        await startCapture();
      }
    });
  }, [startCapture, stopCapture]);

  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      invoke("stop_system_audio_capture").catch(() => {});
    };
  }, []);

  // Debounced save to prevent race conditions and improve performance
  useEffect(() => {
    // Clear any pending save
    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
    }

    // Only debounce if there are messages to save
    if (
      !conversation.id ||
      conversation.updatedAt === 0 ||
      conversation.messages.length === 0
    ) {
      return;
    }

    // Debounce saves (only save 500ms after last change)
    saveTimeoutRef.current = setTimeout(async () => {
      // Don't save if already saving (prevent concurrent saves)
      if (isSavingRef.current) {
        return;
      }

      try {
        isSavingRef.current = true;
        await saveConversation(conversation);
      } catch (error) {
        console.error("Failed to save system audio conversation:", error);
      } finally {
        isSavingRef.current = false;
      }
    }, CONVERSATION_SAVE_DEBOUNCE_MS);

    // Cleanup on unmount or dependency change
    return () => {
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
      }
    };
  }, [
    conversation.messages.length,
    conversation.title,
    conversation.id,
    conversation.updatedAt,
  ]);

  const startNewConversation = useCallback(() => {
    setConversation({
      id: generateConversationId("sysaudio"),
      title: "",
      messages: [],
      createdAt: 0,
      updatedAt: 0,
    });
    setLastTranscription("");
    setLastAIResponse("");
    resetTranscript();
    setError("");
    setSetupRequired(false);
    setIsProcessing(false);
    setIsAIProcessing(false);
    setIsPopoverOpen(false);
    setUseSystemPrompt(true);
  }, [resetTranscript]);

  // Update VAD configuration
  const updateVadConfiguration = useCallback(async (config: VadConfig) => {
    try {
      setVadConfig(config);
      safeLocalStorage.setItem("vad_config", JSON.stringify(config));
      await invoke("update_vad_config", { config });
    } catch (error) {
      console.error("Failed to update VAD config:", error);
    }
  }, []);

  useEffect(() => {
    if (capturing) {
      setIsContinuousMode(!vadConfig.enabled);

      if (!vadConfig.enabled) {
        setIsRecordingInContinuousMode(false);
      }
    }
  }, [vadConfig.enabled, capturing]);

  // Keyboard arrow key support for scrolling (local shortcut)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!active || !isPopoverOpen) return;

      const scrollElement = scrollAreaRef.current?.querySelector(
        "[data-radix-scroll-area-viewport]"
      ) as HTMLElement;

      if (!scrollElement) return;

      const scrollAmount = 100; // pixels to scroll

      if (e.key === "ArrowDown") {
        e.preventDefault();
        scrollElement.scrollBy({ top: scrollAmount, behavior: "smooth" });
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        scrollElement.scrollBy({ top: -scrollAmount, behavior: "smooth" });
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [active, isPopoverOpen]);

  // Ctrl+G: answer now. Ctrl+1..4: follow-up actions.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!active || !isPopoverOpen || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey)
        return;
      if (e.key.toLowerCase() === "g") {
        e.preventDefault();
        generateNow();
        return;
      }
      const n = Number(e.key);
      if (n >= 1 && n <= 4 && quickActions[n - 1] && !isAIProcessing) {
        e.preventDefault();
        handleQuickActionClick(quickActions[n - 1]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Keyboard shortcuts for continuous mode recording (local shortcuts)
  useEffect(() => {
    const handleRecordingShortcuts = (e: KeyboardEvent) => {
      if (!active || !isPopoverOpen || !isContinuousMode) return;
      if (isProcessing || isAIProcessing) return;

      // Enter: Start recording (when not recording) or Stop & Send (when recording)
      if (e.key === "Enter" && !e.shiftKey && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        if (!isRecordingInContinuousMode) {
          startContinuousRecording();
        } else {
          manualStopAndSend();
        }
      }

      // Escape: Ignore recording (when recording)
      if (e.key === "Escape" && isRecordingInContinuousMode) {
        e.preventDefault();
        ignoreContinuousRecording();
      }

      // Space: Start recording (when not recording) - only if not typing in input
      if (
        e.key === " " &&
        !isRecordingInContinuousMode &&
        !e.metaKey &&
        !e.ctrlKey &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement)
      ) {
        e.preventDefault();
        startContinuousRecording();
      }
    };

    window.addEventListener("keydown", handleRecordingShortcuts);
    return () =>
      window.removeEventListener("keydown", handleRecordingShortcuts);
  }, [
    active,
    isPopoverOpen,
    isContinuousMode,
    isRecordingInContinuousMode,
    isProcessing,
    isAIProcessing,
    startContinuousRecording,
    manualStopAndSend,
    ignoreContinuousRecording,
  ]);

  return {
    capturing,
    isProcessing,
    isAIProcessing,
    lastTranscription,
    lastAIResponse,
    error,
    setupRequired,
    startCapture,
    stopCapture,
    handleSetup,
    isPopoverOpen,
    setIsPopoverOpen,
    // Conversation management
    conversation,
    setConversation,
    // AI processing
    processWithAI,
    // Context management
    useSystemPrompt,
    setUseSystemPrompt: updateUseSystemPrompt,
    contextContent,
    setContextContent: updateContextContent,
    startNewConversation,
    quickActions,
    addQuickAction,
    removeQuickAction,
    isManagingQuickActions,
    setIsManagingQuickActions,
    showQuickActions,
    setShowQuickActions,
    handleQuickActionClick,
    // Listen modes and transcript
    listenMode,
    setListenMode,
    responseTrigger,
    setResponseTrigger,
    transcript,
    generateNow,
    autoRecap,
    setAutoRecap,
    smartFollowups,
    followupsLoading,
    smartFollowupsEnabled,
    setSmartFollowupsEnabled,
    askFollowup,
    // Live assist
    pace,
    setPace,
    paused,
    pauseCapture,
    resumeCapture,
    reconnecting,
    notice,
    micTrack,
    setMicTrack,
    addMicSegment,
    addPushToTalkSegment,
    // VAD configuration
    vadConfig,
    updateVadConfiguration,
    // Continuous recording
    isContinuousMode,
    isRecordingInContinuousMode,
    recordingProgress,
    manualStopAndSend,
    startContinuousRecording,
    ignoreContinuousRecording,
    // Scroll area ref for keyboard navigation
    scrollAreaRef,
  };
}
