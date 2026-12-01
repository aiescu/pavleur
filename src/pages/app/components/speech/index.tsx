import { PushToTalk } from "./PushToTalk";
import { MicTrack } from "./MicTrack";
import { getListenLanguage, LISTEN_LANGUAGES, setListenLanguage } from "@/lib/listen-language";
import { useState, useCallback, useEffect } from "react";
import { Button, ScrollArea } from "@/components";
import {
  HeadphonesIcon,
  AlertCircleIcon,
  LoaderIcon,
  CameraIcon,
  PlusIcon,
  XIcon,
  SparklesIcon,
  PauseIcon,
  PlayIcon,
} from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { ModeSwitcher } from "./ModeSwitcher";
import { RecordingPanel } from "./RecordingPanel";
import { ResultsSection } from "./ResultsSection";
import { SettingsPanel } from "./SettingsPanel";
import { PermissionFlow } from "./PermissionFlow";
import { QuickActions } from "./QuickActions";
import { ListenModeBar } from "./ListenModeBar";
import { AutoResponsesChip } from "./AutoResponsesChip";
import { Warning } from "./Warning";
import { useSystemAudioType } from "@/hooks";
import { useApp } from "@/contexts";
import { cn } from "@/lib/utils";

export const SystemAudio = (
  props: useSystemAudioType & { active: boolean },
) => {
  const {
    capturing,
    isProcessing,
    isAIProcessing,
    lastTranscription,
    lastAIResponse,
    error,
    setupRequired,
    startCapture,
    stopCapture,
    isPopoverOpen,

    useSystemPrompt,
    setUseSystemPrompt,
    contextContent,
    setContextContent,
    startNewConversation,
    conversation,
    quickActions,
    addQuickAction,
    removeQuickAction,
    isManagingQuickActions,
    setIsManagingQuickActions,
    showQuickActions,
    setShowQuickActions,
    handleQuickActionClick,
    vadConfig,
    updateVadConfiguration,
    isRecordingInContinuousMode,
    recordingProgress,
    manualStopAndSend,
    startContinuousRecording,
    ignoreContinuousRecording,
    scrollAreaRef,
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
  } = props;

  const { supportsImages } = useApp();

  // View mode toggle
  const [changingCapture, setChangingCapture] = useState(false);
  const [conversationMode, setConversationMode] = useState(false);

  // Screenshot state
  const [screenshotImage, setScreenshotImage] = useState<string | null>(null);
  const [isCapturingScreenshot, setIsCapturingScreenshot] = useState(false);

  const isVadMode = vadConfig.enabled;
  const hasResponse = lastAIResponse || isAIProcessing;

  // Keyboard shortcut for Cmd+K to toggle view mode
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!props.active || !isPopoverOpen) return;

      // Cmd+K or Ctrl+K to toggle view mode
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setConversationMode((prev) => !prev);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [props.active, isPopoverOpen]);

  // Reset screenshot when processing starts (message is being sent)
  useEffect(() => {
    if (isProcessing && screenshotImage) {
      setScreenshotImage(null);
    }
  }, [isProcessing, screenshotImage]);

  const handleToggleCapture = async () => {
    if (changingCapture) return;
    setChangingCapture(true);
    try {
      if (capturing) await stopCapture();
      else await startCapture();
    } finally {
      setChangingCapture(false);
    }
  };

  const handleModeChange = (vadEnabled: boolean) => {
    updateVadConfiguration({
      ...vadConfig,
      enabled: vadEnabled,
    });
  };

  // Capture screenshot functionality
  const handleCaptureScreenshot = useCallback(async () => {
    if (isCapturingScreenshot) return;

    setIsCapturingScreenshot(true);
    try {
      // Check screen recording permission on macOS
      const platform = navigator.platform.toLowerCase();
      if (platform.includes("mac")) {
        const {
          checkScreenRecordingPermission,
          requestScreenRecordingPermission,
        } = await import("tauri-plugin-macos-permissions-api");

        const hasPermission = await checkScreenRecordingPermission();
        if (!hasPermission) {
          await requestScreenRecordingPermission();
          setIsCapturingScreenshot(false);
          return;
        }
      }

      // Capture screenshot
      const base64: string = await invoke("capture_screenshot", {
        screenId: null, // Use default screen
      });

      setScreenshotImage(base64);
    } catch (err) {
      console.error("Failed to capture screenshot:", err);
    } finally {
      setIsCapturingScreenshot(false);
    }
  }, [isCapturingScreenshot]);

  const handleRemoveScreenshot = useCallback(() => {
    setScreenshotImage(null);
  }, []);

  const [showAudioSettings, setShowAudioSettings] = useState(false);
  const [listenLang, setListenLang] = useState(getListenLanguage);
  const idle = !capturing && !setupRequired && !error && !hasResponse && !transcript.length;

  return (
    <div className="overlay-listen">
      {capturing && micTrack && !paused && <MicTrack onSegment={addMicSegment} />}
      <PushToTalk enabled={capturing && !paused} onSegment={addPushToTalkSegment} />
      <ListenModeBar
        mode={listenMode}
        onModeChange={setListenMode}
        transcript={transcript}
        showTranscript={capturing || transcript.length > 0}
      />
      <ScrollArea className="flex-1 min-h-0" ref={scrollAreaRef}>
        <div className="p-2 space-y-2">
          {idle && (
            <div className="overlay-empty listen-idle">
              <HeadphonesIcon aria-hidden="true" />
              <h2>Listen to the conversation</h2>
              <p>Captures system audio, transcribes it live and suggests answers as the conversation goes.</p>
              <Button disabled={changingCapture} onClick={handleToggleCapture} className="listen-start">
                <HeadphonesIcon />
                Start listening
              </Button>
            </div>
          )}

          {screenshotImage && (
            <div className="flex items-center gap-2 p-2 rounded-lg bg-primary/5 border border-primary/20">
              <img
                src={`data:image/png;base64,${screenshotImage}`}
                alt="Screenshot"
                className="h-12 w-20 object-cover rounded"
              />
              <div className="flex-1 min-w-0">
                <p className="text-[10px] font-medium">Screenshot attached</p>
                <p className="text-[9px] text-muted-foreground">Will be sent with next transcription</p>
              </div>
              <Button size="icon" variant="ghost" className="h-5 w-5" onClick={handleRemoveScreenshot} aria-label="Remove screenshot">
                <XIcon className="h-3 w-3" />
              </Button>
            </div>
          )}

          {error && !setupRequired && (
            <div className="flex items-start gap-2 p-2.5 rounded-lg bg-red-500/10 border border-red-500/30">
              <AlertCircleIcon className="w-3.5 h-3.5 text-red-400 flex-shrink-0 mt-0.5" />
              <p className="text-[11px] text-red-300">{error}</p>
            </div>
          )}

          {setupRequired ? (
            <PermissionFlow onPermissionGranted={() => startCapture()} onPermissionDenied={() => {}} />
          ) : (
            <>
              {capturing && !isVadMode && (
                <RecordingPanel
                  isVadMode={isVadMode}
                  isRecording={isRecordingInContinuousMode}
                  isProcessing={isProcessing}
                  isAIProcessing={isAIProcessing}
                  recordingProgress={recordingProgress}
                  maxDuration={vadConfig.max_recording_duration_secs}
                  onStartRecording={startContinuousRecording}
                  onStopAndSend={manualStopAndSend}
                  onIgnore={ignoreContinuousRecording}
                />
              )}

              <ResultsSection
                lastTranscription={lastTranscription}
                lastAIResponse={lastAIResponse}
                isAIProcessing={isAIProcessing}
                conversation={conversation}
                conversationMode={conversationMode}
                setConversationMode={setConversationMode}
              />

              {showAudioSettings && (
                <div className="listen-audio-settings">
                  <div className="flex items-center justify-between gap-2 p-2">
                    <ModeSwitcher
                      isVadMode={isVadMode}
                      onModeChange={handleModeChange}
                      disabled={isRecordingInContinuousMode || isProcessing || isAIProcessing}
                    />
                    <div className="flex items-center gap-1.5">
                      {supportsImages && (
                        <Button
                          size="sm"
                          variant={screenshotImage ? "default" : "outline"}
                          onClick={handleCaptureScreenshot}
                          disabled={isCapturingScreenshot}
                          className={cn("h-6 text-[10px] gap-1 px-2", screenshotImage && "bg-primary text-primary-foreground")}
                        >
                          {isCapturingScreenshot ? <LoaderIcon className="w-3 h-3 animate-spin" /> : <CameraIcon className="w-3 h-3" />}
                          Screenshot
                        </Button>
                      )}
                      <Button size="sm" variant="ghost" onClick={startNewConversation} className="h-6 text-[10px] gap-1 px-2">
                        <PlusIcon className="w-3 h-3" />
                        New
                      </Button>
                      <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => setShowAudioSettings(false)} aria-label="Close audio settings">
                        <XIcon className="w-3 h-3" />
                      </Button>
                    </div>
                  </div>
                  <SettingsPanel
                    vadConfig={vadConfig}
                    onUpdateVadConfig={updateVadConfiguration}
                    useSystemPrompt={useSystemPrompt}
                    setUseSystemPrompt={setUseSystemPrompt}
                    contextContent={contextContent}
                    setContextContent={setContextContent}
                  />
                  <Warning isVadMode={isVadMode} />
                </div>
              )}
            </>
          )}
        </div>
      </ScrollArea>

      {!setupRequired && responseTrigger !== "transcribe" && (
        <QuickActions
          actions={quickActions}
          onActionClick={handleQuickActionClick}
          onAddAction={addQuickAction}
          onRemoveAction={removeQuickAction}
          isManaging={isManagingQuickActions}
          setIsManaging={setIsManagingQuickActions}
          show={showQuickActions}
          setShow={setShowQuickActions}
          suggestions={smartFollowupsEnabled ? smartFollowups : []}
          suggestionsLoading={smartFollowupsEnabled && followupsLoading}
          onSuggestionClick={askFollowup}
          disabled={isAIProcessing}
        />
      )}

      <footer className="overlay-listen-footer">
        <Button disabled={changingCapture} onClick={handleToggleCapture} variant={capturing ? "outline" : "default"}>
          <HeadphonesIcon />
          {capturing ? "Stop" : "Start listening"}
        </Button>
        {capturing && (
          <Button variant="outline" onClick={paused ? resumeCapture : pauseCapture} title="Pause frees the audio device; the meeting stays open">
            {paused ? <PlayIcon /> : <PauseIcon />}
            {paused ? "Resume" : "Pause"}
          </Button>
        )}
        {responseTrigger !== "transcribe" && (capturing || transcript.length > 0) && (
          <Button variant="outline" onClick={generateNow} disabled={isAIProcessing} title="Answer now (Ctrl+G)">
            <SparklesIcon />
            Generate
          </Button>
        )}
        <span role="status" className="listen-status">
          {reconnecting
            ? "Reconnecting… audio is kept for up to 45 s"
            : paused
              ? "Paused"
              : isProcessing
                ? "Transcribing…"
                : isAIProcessing
                  ? "Answering…"
                  : capturing
                    ? "Listening"
                    : notice}
        </span>
        {/* Always visible: the language is read for every new piece of audio, so changing it mid-call works. */}
        {(
          <select
            className="listen-lang"
            value={listenLang}
            onChange={(e) => {
              setListenLang(e.target.value);
              setListenLanguage(e.target.value);
            }}
            aria-label="Language spoken in the conversation"
            title="Language spoken in the conversation"
          >
            {LISTEN_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.name}
              </option>
            ))}
          </select>
        )}
        <AutoResponsesChip
          trigger={responseTrigger}
          onTriggerChange={setResponseTrigger}
          autoRecap={autoRecap}
          onAutoRecapChange={setAutoRecap}
          smartFollowups={smartFollowupsEnabled}
          onSmartFollowupsChange={setSmartFollowupsEnabled}
          onOpenAudioSettings={() => setShowAudioSettings(true)}
          pace={pace}
          onPaceChange={setPace}
          micTrack={micTrack}
          onMicTrackChange={setMicTrack}
        />
      </footer>
    </div>
  );
};
