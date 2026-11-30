import { Button, Card, Input, Switch } from "@/components";
import { PageLayout } from "@/layouts";
import { DEFAULT_EMAIL_SETTINGS, EmailSettings, getEmailSettings, saveEmailSettings, sendEmail } from "@/lib/email";
import { invoke } from "@tauri-apps/api/core";
import { CheckCircle2Icon, LoaderIcon, MailIcon, XCircleIcon } from "lucide-react";
import { useEffect, useState } from "react";

const Row = ({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) => (
  <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
    <div className="min-w-0">
      <p className="text-sm font-medium">{label}</p>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
    <div className="shrink-0 sm:w-[340px]">{children}</div>
  </div>
);

/** Emails: meeting summaries and "Email this", sent from the user's own SMTP account. */
const Emails = () => {
  const [s, setS] = useState<EmailSettings>(getEmailSettings);
  const [password, setPassword] = useState("");
  const [hasPassword, setHasPassword] = useState(false);
  const [test, setTest] = useState<{ state: "run" | "ok" | "err"; text: string } | null>(null);
  const [cooldown, setCooldown] = useState(0);

  const update = (patch: Partial<EmailSettings>) => {
    const next = { ...s, ...patch };
    setS(next);
    saveEmailSettings(next);
  };

  useEffect(() => {
    if (s.username) invoke<boolean>("smtp_has_password", { username: s.username }).then(setHasPassword).catch(() => setHasPassword(false));
  }, [s.username]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const savePassword = async () => {
    await invoke("smtp_save_password", { username: s.username, password });
    setPassword("");
    setHasPassword(!!password);
  };

  const sendTest = async () => {
    setTest({ state: "run", text: "Sending…" });
    try {
      await sendEmail("Pavleur test email", "# It works\nThis is a test from Pavleur. Meeting summaries will arrive like this.");
      setTest({ state: "ok", text: `Sent to ${s.to.filter(Boolean).join(", ")}` });
    } catch (e) {
      setTest({ state: "err", text: String(e) });
    }
    setCooldown(60);
  };

  const toList = [...s.to, "", "", "", "", ""].slice(0, 5);

  return (
    <PageLayout title="Emails" description="Send meeting summaries and conversations from your own mail account. Nothing goes through Pavleur servers.">
      <div className="flex flex-col gap-4 pb-8">
        <Card className="p-4 flex flex-col gap-4">
          <Row label="Emails" hint="Turn on to send summaries and use Email this">
            <Switch checked={s.enabled} onCheckedChange={(v) => update({ enabled: v })} />
          </Row>
          <Row label="Send after meetings" hint="When a Listen session ends">
            <Switch checked={s.afterMeetings} disabled={!s.enabled} onCheckedChange={(v) => update({ afterMeetings: v })} />
          </Row>
          <Row label="Skip meetings shorter than" hint="Minutes (1 to 240)">
            <Input type="number" min={1} max={240} disabled={!s.enabled || !s.afterMeetings} value={s.minMinutes} onChange={(e) => update({ minMinutes: Math.max(1, Math.min(240, Number(e.target.value) || 2)) })} />
          </Row>
        </Card>

        <Card className="p-4 flex flex-col gap-3">
          <p className="text-sm font-semibold flex items-center gap-2"><MailIcon className="size-4" /> Your mail server (SMTP)</p>
          <p className="text-xs text-muted-foreground">Gmail and Outlook need an app password. Gmail: smtp.gmail.com, port 587, STARTTLS.</p>
          <Row label="Server"><Input placeholder="smtp.example.com" value={s.host} onChange={(e) => update({ host: e.target.value.trim() })} /></Row>
          <Row label="Port and security">
            <div className="flex gap-2">
              <Input type="number" className="w-24" value={s.port} onChange={(e) => update({ port: Number(e.target.value) || 587 })} />
              <select
                className="h-9 flex-1 rounded-md border border-input bg-background px-2 text-sm"
                value={s.security}
                onChange={(e) => update({ security: e.target.value as EmailSettings["security"], port: e.target.value === "tls" ? 465 : e.target.value === "starttls" ? 587 : s.port })}
                aria-label="Security"
              >
                <option value="starttls">STARTTLS (587)</option>
                <option value="tls">TLS (465)</option>
                <option value="none">None (local relay only)</option>
              </select>
            </div>
          </Row>
          <Row label="Username"><Input placeholder="you@example.com" value={s.username} onChange={(e) => update({ username: e.target.value.trim() })} /></Row>
          <Row label="Password" hint={hasPassword ? "Saved in Windows Credential Manager" : "Stored in Windows Credential Manager, not in Pavleur"}>
            <div className="flex gap-2">
              <Input type="password" placeholder={hasPassword ? "•••••••• (saved)" : "App password"} value={password} onChange={(e) => setPassword(e.target.value)} />
              <Button variant="outline" onClick={savePassword} disabled={!s.username}>Save</Button>
            </div>
          </Row>
          <Row label="From"><Input placeholder="you@example.com" value={s.from} onChange={(e) => update({ from: e.target.value.trim() })} /></Row>
        </Card>

        <Card className="p-4 flex flex-col gap-3">
          <Row label="Send to" hint="Up to 5 addresses. The first goes in To, the rest in CC.">
            <div className="flex flex-col gap-1.5">
              {toList.map((v, i) => (
                <Input
                  key={i}
                  placeholder={i === 0 ? "you@example.com" : "optional"}
                  value={v}
                  onChange={(e) => {
                    const next = [...toList];
                    next[i] = e.target.value.trim();
                    update({ to: next.filter(Boolean) });
                  }}
                />
              ))}
            </div>
          </Row>
          <Row label="Subject" hint="{title} and {date} are filled in">
            <Input value={s.subject} onChange={(e) => update({ subject: e.target.value || DEFAULT_EMAIL_SETTINGS.subject })} />
          </Row>
          <Row label="Summary, decisions and action items"><Switch checked={s.includeSummary} onCheckedChange={(v) => update({ includeSummary: v })} /></Row>
          <Row label="My notes"><Switch checked={s.includeNotes} onCheckedChange={(v) => update({ includeNotes: v })} /></Row>
          <Row label="Full transcript" hint="Long transcripts are trimmed"><Switch checked={s.includeTranscript} onCheckedChange={(v) => update({ includeTranscript: v })} /></Row>
        </Card>

        <div className="flex items-center gap-3">
          <Button onClick={sendTest} disabled={!s.host || !s.from || !s.to.length || cooldown > 0 || test?.state === "run"}>
            {test?.state === "run" ? <LoaderIcon className="size-4 animate-spin" /> : <MailIcon className="size-4" />}
            {cooldown > 0 ? `Send test email (${cooldown}s)` : "Send test email"}
          </Button>
          {test && test.state !== "run" && (
            <p className={`text-xs flex items-center gap-1.5 ${test.state === "err" ? "text-red-400" : "text-muted-foreground"}`}>
              {test.state === "ok" ? <CheckCircle2Icon className="size-4 text-green-500" /> : <XCircleIcon className="size-4" />}
              {test.text}
            </p>
          )}
        </div>
      </div>
    </PageLayout>
  );
};

export default Emails;
