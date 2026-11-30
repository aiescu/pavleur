import { OverlayOptions } from "./components/OverlayOptions";
﻿import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { ErrorBoundary } from "react-error-boundary";
import {
  GripVertical,
  Headphones,
  LayoutDashboard,
  MessageSquare,
} from "lucide-react";
import { Button, Card, CustomCursor } from "@/components";
import { ScreenShareVisibility } from "@/components/ScreenShareVisibility";
import { useApp } from "@/hooks";
import { useApp as useAppContext } from "@/contexts";
import { getPlatform } from "@/lib";
import { ErrorLayout } from "@/layouts";
import { Completion, SystemAudio } from "./components";
import appIcon from "../../../src-tauri/icons/128x128.png";

const App = () => {
  const [tab, setTab] = useState<"ask" | "listen">("ask");
  const { isHidden, systemAudio } = useApp(tab === "listen");
  const { customizable } = useAppContext();
  const [dashboardError, setDashboardError] = useState(false);
  const [size, setSize] = useState<string>(() => {
    try {
      return localStorage.getItem("overlay_size") || "M";
    } catch {
      return "M";
    }
  });
  const [meetingApp, setMeetingApp] = useState<string | null>(null);
  const [dismissedApp, setDismissedApp] = useState<string | null>(null);

  const applySize = async (preset: string) => {
    try {
      await invoke("set_overlay_size", { preset });
      setSize(preset);
      localStorage.setItem("overlay_size", preset);
    } catch (e) {
      console.error("Failed to resize overlay:", e);
    }
  };

  // Meeting detection: when a call starts, offer to start transcription inside the overlay (no system notification).
  useEffect(() => {
    if (systemAudio.capturing) return;
    let alive = true;
    const check = async () => {
      if (localStorage.getItem("meeting_detection") === "false") return;
      try {
        const app = await invoke<string | null>("detect_meeting");
        if (!alive) return;
        setMeetingApp(app);
        if (!app) setDismissedApp(null);
      } catch {
        /* detection is best effort */
      }
    };
    void check();
    const timer = setInterval(check, 10_000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [systemAudio.capturing]);
  const showMeetingPrompt = !!meetingApp && meetingApp !== dismissedApp && !systemAudio.capturing;

  useEffect(() => {
    if (systemAudio.isPopoverOpen) setTab("listen");
  }, [systemAudio.isPopoverOpen]);

  useEffect(() => {
    const subscription = listen("focus-text-input", () => setTab("ask"));
    return () => {
      void subscription.then((stop) => stop());
    };
  }, []);

  async function openDashboard() {
    try {
      await invoke("open_dashboard");
      setDashboardError(false);
    } catch {
      setDashboardError(true);
    }
  }

  return (
    <ErrorBoundary fallbackRender={() => <ErrorLayout isCompact />}>
      <div hidden={isHidden} className="overlay-window">
        <Card className="overlay-surface">
          <header className="overlay-header" data-tauri-drag-region>
            <div className="overlay-brand">
              <img src={appIcon} alt="" />
              Pavleur
            </div>
            <div
              className="overlay-switch"
              role="group"
              aria-label="Overlay mode"
            >
              <button
                type="button"
                aria-pressed={tab === "ask"}
                onClick={() => setTab("ask")}
              >
                <MessageSquare />
                Ask
              </button>
              <button
                type="button"
                aria-pressed={tab === "listen"}
                onClick={() => setTab("listen")}
              >
                <Headphones />
                Listen
              </button>
            </div>
            <span className="overlay-status">
              {systemAudio.capturing ? "Session active" : "Ready"}
            </span>
            <Button
              size="sm"
              variant="ghost"
              onClick={openDashboard}
              aria-label="Open Pavleur dashboard"
            >
              <LayoutDashboard />
              Dashboard
            </Button>
            <ScreenShareVisibility compact />
            <OverlayOptions />
            <span
              data-tauri-drag-region
              className="overlay-grip"
              aria-label="Drag overlay"
            >
              <GripVertical />
            </span>
          </header>
          {dashboardError && <p role="alert">Could not open the dashboard.</p>}
          {showMeetingPrompt && (
            <div className="meeting-prompt" role="status">
              <Headphones aria-hidden="true" />
              <span>{meetingApp} meeting detected</span>
              <Button
                size="sm"
                onClick={() => {
                  setTab("listen");
                  setDismissedApp(meetingApp);
                  void systemAudio.startCapture();
                }}
              >
                Start transcription
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setDismissedApp(meetingApp)}>
                Dismiss
              </Button>
            </div>
          )}
          <section
            className="overlay-pane"
            aria-label="Ask workspace"
            hidden={tab !== "ask"}
          >
            <Completion
              isHidden={isHidden || tab !== "ask"}
              quickActions={systemAudio.quickActions}
            />
          </section>
          <section
            className="overlay-pane"
            aria-label="Listen workspace"
            hidden={tab !== "listen"}
          >
            <SystemAudio {...systemAudio} active={tab === "listen"} />
          </section>
          <div className="overlay-sizebar" role="group" aria-label="Overlay size">
            <span>Size</span>
            {["S", "M", "L", "XL", "Full"].map((p) => (
              <button key={p} type="button" aria-pressed={size === p} onClick={() => applySize(p)}>
                {p}
              </button>
            ))}
          </div>
        </Card>
        {customizable.cursor.type === "invisible" &&
          getPlatform() !== "linux" && <CustomCursor />}
      </div>
    </ErrorBoundary>
  );
};
export default App;
