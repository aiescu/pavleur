import { Button, Card, Empty, Input } from "@/components";
import { PageLayout } from "@/layouts";
import {
  addFilesFromPicker,
  deleteFile,
  getFile,
  LibraryFile,
  listFiles,
  searchEverything,
  SearchHit,
} from "@/lib/database";
import { FileTextIcon, FolderOpenIcon, LoaderIcon, MessagesSquareIcon, NotebookTextIcon, PlusIcon, SearchIcon, Trash2Icon } from "lucide-react";
import moment from "moment";
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

const fmtSize = (b: number) => (b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`);

/** Files library: documents read on this computer, searchable together with chats and meetings. */
const Files = () => {
  const navigate = useNavigate();
  const [files, setFiles] = useState<LibraryFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "chat" | "meeting" | "file">("all");
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const [preview, setPreview] = useState<LibraryFile | null>(null);

  const load = useCallback(() => {
    listFiles()
      .then(setFiles)
      .catch((e) => setErrors([String(e)]))
      .finally(() => setLoading(false));
  }, []);
  useEffect(load, [load]);

  useEffect(() => {
    if (query.trim().length < 2) {
      setHits(null);
      return;
    }
    const t = setTimeout(() => {
      searchEverything(query, filter).then(setHits).catch(() => setHits([]));
    }, 200);
    return () => clearTimeout(t);
  }, [query, filter]);

  const add = async () => {
    setAdding(true);
    setErrors([]);
    try {
      const { errors } = await addFilesFromPicker();
      setErrors(errors);
      load();
    } finally {
      setAdding(false);
    }
  };

  const open = async (h: SearchHit) => {
    if (h.kind === "chat") navigate(`/chats/view/${h.id}`);
    else if (h.kind === "meeting") navigate(`/meetings/view/${h.id}`);
    else setPreview(await getFile(h.id));
  };

  return (
    <PageLayout title="Files" description="Documents you add are read on this computer. Attach them to questions in the overlay, or search them together with chats and meetings.">
      <div className="flex flex-col gap-3 pb-8">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[220px]">
            <SearchIcon className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="text"
              placeholder="Search everything: chats, meeting transcripts, recaps, notes and file text…"
              className="pl-9"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search everything"
            />
          </div>
          <div className="flex rounded-md border border-border overflow-hidden text-xs" role="tablist" aria-label="Search in">
            {(["all", "chat", "meeting", "file"] as const).map((f) => (
              <button
                key={f}
                role="tab"
                aria-selected={filter === f}
                onClick={() => setFilter(f)}
                className={`px-3 py-2 ${filter === f ? "bg-secondary text-foreground" : "text-muted-foreground"}`}
              >
                {f === "all" ? "All" : f === "chat" ? "Chats" : f === "meeting" ? "Meetings" : "Files"}
              </button>
            ))}
          </div>
          <Button onClick={add} disabled={adding}>
            {adding ? <LoaderIcon className="size-4 animate-spin" /> : <PlusIcon className="size-4" />}
            Add files
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">PDF, Word, PowerPoint, Excel, text, Markdown, CSV, JSON, and images. Up to 50 MB each. Scanned PDFs and images are read with the OCR built into Windows.</p>
        {errors.length > 0 && (
          <div className="rounded-md border border-red-500/40 bg-red-500/10 p-2 text-xs text-red-300 space-y-1">
            {errors.map((e) => (
              <p key={e}>{e}</p>
            ))}
          </div>
        )}

        {hits !== null ? (
          <div className="flex flex-col gap-2">
            <p className="text-xs text-muted-foreground">{hits.length} result{hits.length === 1 ? "" : "s"}, searched on this computer</p>
            {hits.map((h) => {
              const Icon = h.kind === "chat" ? MessagesSquareIcon : h.kind === "meeting" ? NotebookTextIcon : FileTextIcon;
              return (
                <Card key={h.kind + h.id} className="p-3 cursor-pointer hover:bg-secondary/40" onClick={() => open(h)}>
                  <div className="flex items-center gap-2 text-sm font-medium">
                    <Icon className="size-4 text-muted-foreground" />
                    {h.title}
                    <span className="ml-auto text-[11px] text-muted-foreground">{moment(h.at).fromNow()}</span>
                  </div>
                  <p data-no-i18n className="mt-1 text-xs text-muted-foreground">{h.snippet}</p>
                </Card>
              );
            })}
          </div>
        ) : files.length === 0 ? (
          <Empty isLoading={loading} icon={FolderOpenIcon} title="No files yet" description="Add a résumé, a job description or meeting notes. They stay on this computer." />
        ) : (
          files.map((f) => (
            <Card key={f.id} className="p-3 flex items-center gap-3">
              <FileTextIcon className="size-5 text-muted-foreground" />
              <button className="min-w-0 flex-1 text-left" onClick={async () => setPreview(await getFile(f.id))}>
                <p className="text-sm font-medium truncate">{f.name}</p>
                <p className="text-[11px] text-muted-foreground">
                  {f.kind.toUpperCase()} · {fmtSize(f.size)} · added {moment(f.createdAt).fromNow()}
                  {f.truncated ? " · very long, beginning and end kept" : ""}
                </p>
              </button>
              <Button
                size="icon"
                variant="ghost"
                aria-label={`Delete ${f.name}`}
                onClick={async () => {
                  await deleteFile(f.id);
                  load();
                }}
              >
                <Trash2Icon className="size-4" />
              </Button>
            </Card>
          ))
        )}

        {preview && (
          <Card className="p-3 space-y-2">
            <div className="flex items-center gap-2">
              <p className="text-sm font-medium flex-1 truncate">{preview.name}</p>
              <Button size="sm" variant="ghost" onClick={() => setPreview(null)}>
                Close
              </Button>
            </div>
            <pre className="max-h-80 overflow-auto whitespace-pre-wrap text-xs text-muted-foreground">{preview.text.slice(0, 20000)}</pre>
          </Card>
        )}
      </div>
    </PageLayout>
  );
};

export default Files;
