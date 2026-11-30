import { EmailThis, StarPrompt } from "@/components";
import { fillSubject, getEmailSettings, meetingEmailBody } from "@/lib/email";
import { Badge, Button, Card, Input, Markdown, Textarea } from "@/components";
import { useApp } from "@/contexts";
import { PageLayout } from "@/layouts";
import {
  deleteMeeting,
  getMeeting,
  meetingToMarkdown,
  MeetingWithLines,
  RECAP_INSTRUCTION,
  renameMeeting,
  saveMeetingNotes,
  saveMeetingRecap,
} from "@/lib/database/meetings.action";
import { fetchAIResponse } from "@/lib/functions";
import { formatTranscript } from "@/lib/listen-modes";
import { DownloadIcon, LoaderIcon, SparklesIcon, Trash2Icon } from "lucide-react";
import moment from "moment";
import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

const ViewMeeting = () => {
  const { meetingId } = useParams();
  const navigate = useNavigate();
  const { selectedAIProvider, allAiProviders } = useApp();
  const [meeting, setMeeting] = useState<MeetingWithLines | null>(null);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [summarizing, setSummarizing] = useState(false);
  const [summaryDraft, setSummaryDraft] = useState("");
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  const load = useCallback(async () => {
    if (!meetingId) return;
    const m = await getMeeting(meetingId);
    setMeeting(m);
    setTitle(m?.title || "");
    setNotes(m?.notes || "");
    setLoading(false);
  }, [meetingId]);

  useEffect(() => {
    load().catch((err) => {
      console.error(err);
      setLoading(false);
    });
  }, [load]);

  const summarize = async () => {
    if (!meeting || summarizing) return;
    const provider = allAiProviders.find((p) => p.id === selectedAIProvider.provider);
    if (!provider) {
      setError("Choose an AI provider in Providers first.");
      return;
    }
    setError("");
    setSummarizing(true);
    setSummaryDraft("");
    let recap = "";
    try {
      const text = formatTranscript(meeting.lines, 24000);
      const extra = notes.trim() ? `\n\nThe user's own notes:\n${notes.trim()}` : "";
      for await (const chunk of fetchAIResponse({
        provider,
        selectedProvider: selectedAIProvider,
        systemPrompt: "You write accurate, concise meeting recaps.",
        history: [],
        userMessage: `Meeting transcript (oldest first):\n${text}${extra}\n\n${RECAP_INSTRUCTION}`,
        imagesBase64: [],
      })) {
        recap += chunk;
        setSummaryDraft(recap);
      }
      if (recap.startsWith("API request failed")) {
        setError(recap);
      } else if (recap.trim()) {
        await saveMeetingRecap(meeting.id, recap.trim());
        setMeeting({ ...meeting, recap: recap.trim() });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSummarizing(false);
      setSummaryDraft("");
    }
  };

  const download = () => {
    if (!meeting) return;
    const md = meetingToMarkdown({ ...meeting, title, notes });
    const blob = new Blob([md], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${title.replace(/[^\w\- ]+/g, "").trim() || "meeting"}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const remove = async () => {
    if (!meeting) return;
    await deleteMeeting(meeting.id);
    navigate("/meetings");
  };

  if (!meeting) {
    return (
      <PageLayout title="Meeting" description="" allowBackButton>
        <p className="text-sm text-muted-foreground">
          {loading ? "Loading..." : "This meeting no longer exists."}
        </p>
      </PageLayout>
    );
  }

  const minutes = meeting.endedAt
    ? Math.max(1, Math.round((meeting.endedAt - meeting.createdAt) / 60000))
    : null;
  const recapText = summarizing ? summaryDraft : meeting.recap;

  return (
    <PageLayout
      title="Meeting"
      description={`${moment(meeting.createdAt).format("ddd, MMM D, hh:mm A")}${
        minutes ? ` · ${minutes} min` : ""
      } · ${meeting.lines.length} lines`}
      allowBackButton
      rightSlot={
        <div className="flex items-center gap-1.5">
          <EmailThis
            subject={fillSubject(getEmailSettings().subject, meeting.title, meeting.createdAt)}
            body={() => meetingEmailBody(meeting)}
          />
          <Button size="sm" variant="outline" onClick={download}>
            <DownloadIcon className="w-3.5 h-3.5 mr-1" /> Download
          </Button>
          {confirmDelete ? (
            <>
              <Button size="sm" variant="destructive" onClick={remove}>
                Delete for good
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(false)}>
                Cancel
              </Button>
            </>
          ) : (
            <Button size="sm" variant="outline" onClick={() => setConfirmDelete(true)}>
              <Trash2Icon className="w-3.5 h-3.5 mr-1" /> Delete
            </Button>
          )}
        </div>
      }
    >
      <div className="flex items-center gap-2">
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={() => renameMeeting(meeting.id, title)}
          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
          className="text-base font-medium"
          aria-label="Meeting title"
        />
        <Badge variant="outline" className="capitalize">
          {meeting.mode}
        </Badge>
      </div>

      <Card className="shadow-none p-4 gap-2">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">Recap</h3>
          <Button
            size="sm"
            variant="outline"
            onClick={summarize}
            disabled={summarizing || meeting.lines.length === 0}
          >
            {summarizing ? (
              <LoaderIcon className="w-3.5 h-3.5 mr-1 animate-spin" />
            ) : (
              <SparklesIcon className="w-3.5 h-3.5 mr-1" />
            )}
            {meeting.recap ? "Summarize again" : "Summarize"}
          </Button>
        </div>
        {error && <p className="text-xs text-red-500">{error}</p>}
        {recapText ? (
          <div className="text-sm">
            <Markdown>{recapText}</Markdown>
          </div>
        ) : null}
        {meeting.recap && !summarizing ? <StarPrompt /> : null}
        {recapText ? null : (
          <p className="text-xs text-muted-foreground">
            No recap yet. Summarize writes the summary, decisions and action items with your AI provider.
          </p>
        )}
      </Card>

      <Card className="shadow-none p-4 gap-2">
        <h3 className="text-sm font-semibold">My notes</h3>
        <Textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          onBlur={() => saveMeetingNotes(meeting.id, notes)}
          placeholder="Your own notes. They are included in the download and in the next recap."
          className="min-h-20 text-sm"
        />
      </Card>

      <Card className="shadow-none p-4 gap-2">
        <h3 className="text-sm font-semibold">Transcript</h3>
        {meeting.lines.length === 0 ? (
          <p className="text-xs text-muted-foreground">No lines were saved.</p>
        ) : (
          <div className="space-y-1.5">
            {meeting.lines.map((l) => (
              <p key={l.id} className="text-sm leading-snug">
                <span className="text-xs text-muted-foreground mr-2 font-mono">
                  {moment(l.timestamp).format("HH:mm:ss")}
                </span>
                <span className="text-xs font-medium mr-1.5">
                  {l.speaker === "me" ? "Me" : "Them"}
                </span>
                <span data-no-i18n>{l.text}</span>
              </p>
            ))}
          </div>
        )}
      </Card>
    </PageLayout>
  );
};

export default ViewMeeting;
