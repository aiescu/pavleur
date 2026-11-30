import { Button, Input } from "@/components";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { emailReady, getEmailSettings, sendEmail } from "@/lib/email";
import { CheckIcon, LoaderIcon, MailIcon } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

/** "Email this": confirm addresses and subject, send once, then show Sent and close. */
export const EmailThis = ({ subject, body, className }: { subject: string; body: () => Promise<string> | string; className?: string }) => {
  const navigate = useNavigate();
  const s = getEmailSettings();
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState(s.to.join(", "));
  const [subj, setSubj] = useState(subject);
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [err, setErr] = useState("");

  if (!s.enabled) return null;
  const ready = emailReady(s);

  const send = async () => {
    setState("sending");
    setErr("");
    try {
      await sendEmail(subj, await body(), to.split(/[,;\s]+/).filter(Boolean));
      setState("sent");
      setTimeout(() => {
        setOpen(false);
        setState("idle");
      }, 1500);
    } catch (e) {
      setState("error");
      setErr(String(e));
    }
  };

  return (
    <Popover open={open} onOpenChange={(o) => state !== "sending" && setOpen(o)}>
      <PopoverTrigger asChild>
        <Button size="sm" variant="outline" className={className} onClick={() => (ready ? setOpen(true) : navigate("/emails"))} title="Email this">
          <MailIcon className="w-3.5 h-3.5 mr-1" /> Email this
        </Button>
      </PopoverTrigger>
      {ready && (
        <PopoverContent align="end" className="w-80 space-y-2">
          <p className="text-xs font-semibold">Send from {s.from}</p>
          <Input value={to} onChange={(e) => setTo(e.target.value)} aria-label="To" placeholder="Addresses, comma separated" />
          <Input value={subj} onChange={(e) => setSubj(e.target.value)} aria-label="Subject" />
          {err && <p className="text-[11px] text-red-400">{err}</p>}
          <Button className="w-full" onClick={send} disabled={state === "sending" || state === "sent" || !to.trim()}>
            {state === "sending" ? <LoaderIcon className="size-4 animate-spin" /> : state === "sent" ? <CheckIcon className="size-4" /> : <MailIcon className="size-4" />}
            {state === "sending" ? "Sending…" : state === "sent" ? "Sent" : "Send"}
          </Button>
        </PopoverContent>
      )}
    </Popover>
  );
};
