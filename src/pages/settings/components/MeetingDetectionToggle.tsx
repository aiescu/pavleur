import { Switch, Label, Header } from "@/components";
import { useState } from "react";

/** Meeting detection: offer to start transcription when Zoom, Meet, Teams, Webex or a Slack huddle starts. */
export const MeetingDetectionToggle = () => {
  const [on, setOn] = useState(() => localStorage.getItem("meeting_detection") !== "false");
  return (
    <div id="meeting-detection" className="space-y-2">
      <Header
        title="Meeting detection"
        description="When a Zoom, Google Meet, Teams, Webex or Slack huddle call is on screen, the overlay offers to start transcription. Checked on this computer from window titles; no notification is shown."
        isMainTitle
      />
      <div className="flex items-center justify-between">
        <Label className="text-sm font-medium">{on ? "Detecting meetings" : "Meeting detection is off"}</Label>
        <Switch
          checked={on}
          onCheckedChange={(v) => {
            setOn(v);
            localStorage.setItem("meeting_detection", String(v));
          }}
          aria-label="Meeting detection"
        />
      </div>
    </div>
  );
};
