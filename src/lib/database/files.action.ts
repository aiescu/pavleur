import { invoke } from "@tauri-apps/api/core";
import { getDatabase } from "./config";

export interface LibraryFile {
  id: string;
  name: string;
  path: string;
  kind: string;
  size: number;
  text: string;
  truncated: boolean;
  createdAt: number;
}

interface FileRow {
  id: string;
  name: string;
  path: string;
  kind: string;
  size: number;
  text: string;
  truncated: number;
  created_at: number;
}

const toFile = (r: FileRow): LibraryFile => ({
  id: r.id,
  name: r.name,
  path: r.path,
  kind: r.kind,
  size: r.size,
  text: r.text,
  truncated: !!r.truncated,
  createdAt: r.created_at,
});

/** Opens the file picker, extracts each file's text locally and stores it. Returns added files and errors. */
export async function addFilesFromPicker(): Promise<{ added: LibraryFile[]; errors: string[] }> {
  const paths = await invoke<string[]>("files_pick");
  return addFilesFromPaths(paths);
}

export async function addFilesFromPaths(paths: string[]): Promise<{ added: LibraryFile[]; errors: string[] }> {
  const db = await getDatabase();
  const added: LibraryFile[] = [];
  const errors: string[] = [];
  for (const path of paths) {
    try {
      const f = await invoke<{ path: string; name: string; size: number; kind: string; text: string; truncated: boolean }>(
        "files_extract",
        { path }
      );
      const file: LibraryFile = {
        id: `file_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
        ...f,
        createdAt: Date.now(),
      };
      await db.execute(
        "INSERT INTO files (id, name, path, kind, size, text, truncated, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
        [file.id, file.name, file.path, file.kind, file.size, file.text, file.truncated ? 1 : 0, file.createdAt]
      );
      added.push(file);
    } catch (e) {
      errors.push(`${path.split(/[\\/]/).pop()}: ${String(e)}`);
    }
  }
  return { added, errors };
}

export async function listFiles(): Promise<LibraryFile[]> {
  const db = await getDatabase();
  const rows = await db.select<FileRow[]>(
    "SELECT id, name, path, kind, size, '' AS text, truncated, created_at FROM files ORDER BY created_at DESC"
  );
  return rows.map(toFile);
}

export async function getFile(id: string): Promise<LibraryFile | null> {
  const db = await getDatabase();
  const rows = await db.select<FileRow[]>("SELECT * FROM files WHERE id = $1", [id]);
  return rows[0] ? toFile(rows[0]) : null;
}

export async function deleteFile(id: string): Promise<void> {
  const db = await getDatabase();
  await db.execute("DELETE FROM files WHERE id = $1", [id]);
}

/** The text that goes with a question when files are attached, trimmed to a budget per file. */
export async function filesAsContext(ids: string[], budgetPerFile = 24_000): Promise<string> {
  const parts: string[] = [];
  for (const id of ids) {
    const f = await getFile(id);
    if (!f) continue;
    const t =
      f.text.length > budgetPerFile
        ? `${f.text.slice(0, (budgetPerFile * 2) / 3)}\n[...]\n${f.text.slice(-budgetPerFile / 3)}`
        : f.text;
    parts.push(`=== File: ${f.name} ===\n${t}`);
  }
  return parts.join("\n\n");
}

export interface SearchHit {
  kind: "chat" | "meeting" | "file";
  id: string;
  title: string;
  snippet: string;
  at: number;
}

function snippetAround(text: string, q: string, width = 140): string {
  const i = text.toLowerCase().indexOf(q.toLowerCase());
  if (i < 0) return text.slice(0, width);
  let start = Math.max(0, i - width / 2);
  let end = Math.min(text.length, start + width);
  // Start and end on whole words so the preview never opens with half a word.
  if (start > 0) {
    const space = text.indexOf(" ", start);
    if (space >= 0 && space < i) start = space + 1;
  }
  if (end < text.length) {
    const space = text.lastIndexOf(" ", end);
    if (space > i + q.length) end = space;
  }
  return (start > 0 ? "…" : "") + text.slice(start, end).replace(/\s+/g, " ").trim() + (end < text.length ? "…" : "");
}

/** Searches chats, meeting transcripts/recaps/notes and file text locally. Needs at least 2 characters. */
export async function searchEverything(query: string, filter: "all" | "chat" | "meeting" | "file" = "all"): Promise<SearchHit[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const db = await getDatabase();
  const like = `%${q.replace(/[%_]/g, (m) => "\\" + m)}%`;
  const hits: SearchHit[] = [];
  if (filter === "all" || filter === "chat") {
    const rows = await db.select<{ id: string; title: string; content: string; ts: number }[]>(
      `SELECT c.id, c.title, m.content, m.timestamp AS ts FROM messages m JOIN conversations c ON c.id = m.conversation_id
       WHERE m.content LIKE $1 ESCAPE '\\' OR c.title LIKE $1 ESCAPE '\\' ORDER BY m.timestamp DESC LIMIT 50`,
      [like]
    );
    const seen = new Set<string>();
    for (const r of rows) {
      if (seen.has(r.id)) continue;
      seen.add(r.id);
      hits.push({ kind: "chat", id: r.id, title: r.title, snippet: snippetAround(r.content, q), at: r.ts });
    }
  }
  if (filter === "all" || filter === "meeting") {
    const rows = await db.select<{ id: string; title: string; text: string; ts: number }[]>(
      `SELECT m.id, m.title, l.text, l.timestamp AS ts FROM meeting_lines l JOIN meetings m ON m.id = l.meeting_id
       WHERE l.text LIKE $1 ESCAPE '\\'
       UNION ALL
       SELECT id, title, COALESCE(recap, '') || ' ' || COALESCE(notes, '') || ' ' || title, updated_at FROM meetings
       WHERE recap LIKE $1 ESCAPE '\\' OR notes LIKE $1 ESCAPE '\\' OR title LIKE $1 ESCAPE '\\'
       ORDER BY ts DESC LIMIT 50`,
      [like]
    );
    const seen = new Set<string>();
    for (const r of rows) {
      if (seen.has(r.id)) continue;
      seen.add(r.id);
      hits.push({ kind: "meeting", id: r.id, title: r.title, snippet: snippetAround(r.text, q), at: r.ts });
    }
  }
  if (filter === "all" || filter === "file") {
    const rows = await db.select<{ id: string; name: string; text: string; created_at: number }[]>(
      `SELECT id, name, text, created_at FROM files WHERE text LIKE $1 ESCAPE '\\' OR name LIKE $1 ESCAPE '\\'
       ORDER BY created_at DESC LIMIT 50`,
      [like]
    );
    for (const r of rows) hits.push({ kind: "file", id: r.id, title: r.name, snippet: snippetAround(r.text, q), at: r.created_at });
  }
  return hits.sort((a, b) => b.at - a.at);
}
