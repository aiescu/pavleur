import { getDatabase } from "./config";

export interface MeetingLine {
  id: string;
  meetingId: string;
  speaker: "them" | "me";
  text: string;
  timestamp: number;
}

export interface Meeting {
  id: string;
  title: string;
  mode: string;
  createdAt: number;
  updatedAt: number;
  endedAt: number | null;
  recap: string | null;
  notes: string | null;
  lineCount?: number;
}

export interface MeetingWithLines extends Meeting {
  lines: MeetingLine[];
}

interface MeetingRow {
  id: string;
  title: string;
  mode: string;
  created_at: number;
  updated_at: number;
  ended_at: number | null;
  recap: string | null;
  notes: string | null;
  line_count?: number;
}

const toMeeting = (r: MeetingRow): Meeting => ({
  id: r.id,
  title: r.title,
  mode: r.mode,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
  endedAt: r.ended_at,
  recap: r.recap,
  notes: r.notes,
  lineCount: r.line_count,
});

export const generateMeetingId = () =>
  `meeting_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;

export function defaultMeetingTitle(at: number = Date.now()): string {
  const d = new Date(at);
  return `Meeting ${d.toLocaleDateString([], {
    month: "short",
    day: "numeric",
  })}, ${d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
}

export async function createMeeting(id: string, mode: string): Promise<void> {
  const db = await getDatabase();
  const now = Date.now();
  await db.execute(
    "INSERT INTO meetings (id, title, mode, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
    [id, defaultMeetingTitle(now), mode, now, now]
  );
}

/** Saves one finalized line. Idempotent on the line id, so a retry never duplicates it. */
export async function addMeetingLine(line: MeetingLine): Promise<void> {
  const db = await getDatabase();
  await db.execute(
    "INSERT OR IGNORE INTO meeting_lines (id, meeting_id, speaker, text, timestamp) VALUES (?, ?, ?, ?, ?)",
    [line.id, line.meetingId, line.speaker, line.text, line.timestamp]
  );
  await db.execute("UPDATE meetings SET updated_at = ? WHERE id = ?", [
    line.timestamp,
    line.meetingId,
  ]);
}

export async function endMeeting(id: string): Promise<void> {
  const db = await getDatabase();
  const now = Date.now();
  await db.execute(
    "UPDATE meetings SET ended_at = ?, updated_at = ? WHERE id = ?",
    [now, now, id]
  );
}

/** Removes a meeting that ended without any transcript. */
export async function deleteMeetingIfEmpty(id: string): Promise<boolean> {
  const db = await getDatabase();
  const rows = await db.select<{ n: number }[]>(
    "SELECT COUNT(*) AS n FROM meeting_lines WHERE meeting_id = ?",
    [id]
  );
  if ((rows[0]?.n ?? 0) > 0) return false;
  await db.execute("DELETE FROM meetings WHERE id = ?", [id]);
  return true;
}

export async function getAllMeetings(): Promise<Meeting[]> {
  const db = await getDatabase();
  const rows = await db.select<MeetingRow[]>(
    `SELECT m.*, (SELECT COUNT(*) FROM meeting_lines l WHERE l.meeting_id = m.id) AS line_count
     FROM meetings m ORDER BY m.updated_at DESC`
  );
  return rows.map(toMeeting);
}

export async function getMeeting(id: string): Promise<MeetingWithLines | null> {
  const db = await getDatabase();
  const rows = await db.select<MeetingRow[]>("SELECT * FROM meetings WHERE id = ?", [id]);
  if (!rows[0]) return null;
  const lines = await db.select<
    { id: string; meeting_id: string; speaker: string; text: string; timestamp: number }[]
  >("SELECT * FROM meeting_lines WHERE meeting_id = ? ORDER BY timestamp ASC", [id]);
  return {
    ...toMeeting(rows[0]),
    lines: lines.map((l) => ({
      id: l.id,
      meetingId: l.meeting_id,
      speaker: l.speaker === "me" ? "me" : "them",
      text: l.text,
      timestamp: l.timestamp,
    })),
  };
}

export async function renameMeeting(id: string, title: string): Promise<void> {
  const db = await getDatabase();
  await db.execute("UPDATE meetings SET title = ?, updated_at = ? WHERE id = ?", [
    title.trim() || defaultMeetingTitle(),
    Date.now(),
    id,
  ]);
}

export async function saveMeetingRecap(id: string, recap: string): Promise<void> {
  const db = await getDatabase();
  await db.execute("UPDATE meetings SET recap = ? WHERE id = ?", [recap, id]);
}

export async function saveMeetingNotes(id: string, notes: string): Promise<void> {
  const db = await getDatabase();
  await db.execute("UPDATE meetings SET notes = ?, updated_at = ? WHERE id = ?", [
    notes,
    Date.now(),
    id,
  ]);
}

export async function deleteMeeting(id: string): Promise<void> {
  const db = await getDatabase();
  await db.execute("DELETE FROM meeting_lines WHERE meeting_id = ?", [id]);
  await db.execute("DELETE FROM meetings WHERE id = ?", [id]);
}

export function meetingToMarkdown(m: MeetingWithLines): string {
  const fmt = (t: number) =>
    new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const parts = [
    `# ${m.title}`,
    "",
    `Date: ${new Date(m.createdAt).toLocaleString()}`,
    m.endedAt ? `Duration: ${Math.max(1, Math.round((m.endedAt - m.createdAt) / 60000))} min` : "",
    "",
  ];
  if (m.recap) parts.push("## Recap", "", m.recap, "");
  if (m.notes) parts.push("## Notes", "", m.notes, "");
  parts.push("## Transcript", "");
  for (const l of m.lines) {
    parts.push(`**${fmt(l.timestamp)} ${l.speaker === "me" ? "Me" : "Them"}:** ${l.text}`, "");
  }
  return parts.filter((p, i, a) => !(p === "" && a[i - 1] === "")).join("\n");
}

export const RECAP_INSTRUCTION =
  "Write a recap of this meeting for the user. Use these sections: Summary (2-4 lines), Decisions (what was decided and who decided it), Action items (one bullet each: owner, task, deadline; write \"owner not named\" or \"no deadline given\" when the transcript does not say), Open questions. Use short bullet points. Only include what was actually said.";
