import { Button } from "@/components";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { addFilesFromPicker, LibraryFile, listFiles } from "@/lib/database";
import { getAttachedDocs, setAttachedDocs, useAttachedDocs } from "@/lib/attached-docs";
import { CheckIcon, FolderOpenIcon, LoaderIcon, PlusIcon } from "lucide-react";
import { useEffect, useState } from "react";

/** Library button in the composer: attach documents from Files; their text goes with the next questions. */
export const LibraryPicker = ({ disabled }: { disabled?: boolean }) => {
  const attached = useAttachedDocs();
  const [open, setOpen] = useState(false);
  const [files, setFiles] = useState<LibraryFile[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) listFiles().then(setFiles).catch((e) => setError(String(e)));
  }, [open]);

  const toggle = (id: string) => {
    const cur = getAttachedDocs();
    setAttachedDocs(cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]);
  };

  const add = async () => {
    setBusy(true);
    setError("");
    try {
      const { added, errors } = await addFilesFromPicker();
      if (errors.length) setError(errors.join(" · "));
      setAttachedDocs([...getAttachedDocs(), ...added.map((f) => f.id)]);
      setFiles(await listFiles());
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button size="icon" disabled={disabled} title="Attach documents from your library" aria-label="Attach documents">
            <FolderOpenIcon className="h-4 w-4" />
          </Button>
        </PopoverTrigger>
        {attached.length > 0 && (
          <div className="absolute -top-2 -right-2 bg-primary-foreground text-primary rounded-full h-5 w-5 flex border border-primary items-center justify-center text-xs font-medium">
            {attached.length}
          </div>
        )}
        <PopoverContent align="start" side="top" className="w-80 p-2 space-y-1" sideOffset={8}>
          <div className="flex items-center justify-between px-1 pb-1">
            <p className="text-xs font-semibold">Documents for the next questions</p>
            <Button size="sm" variant="ghost" onClick={add} disabled={busy}>
              {busy ? <LoaderIcon className="h-3.5 w-3.5 animate-spin" /> : <PlusIcon className="h-3.5 w-3.5" />} Add
            </Button>
          </div>
          {files.length === 0 && <p className="px-1 py-2 text-xs text-muted-foreground">No files yet. Add a PDF, Word or text file; it is read on this computer.</p>}
          <div className="max-h-56 overflow-y-auto space-y-0.5">
            {files.map((f) => {
              const on = attached.includes(f.id);
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => toggle(f.id)}
                  className={`w-full flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs ${on ? "bg-secondary" : "hover:bg-secondary/50"}`}
                  aria-pressed={on}
                >
                  <span className={`flex h-4 w-4 items-center justify-center rounded border ${on ? "bg-primary border-primary text-primary-foreground" : "border-border"}`}>
                    {on && <CheckIcon className="h-3 w-3" />}
                  </span>
                  <span className="truncate flex-1">{f.name}</span>
                  <span className="text-muted-foreground">{f.kind.toUpperCase()}</span>
                </button>
              );
            })}
          </div>
          {error && <p className="px-1 text-[11px] text-red-400">{error}</p>}
        </PopoverContent>
      </Popover>
    </div>
  );
};
