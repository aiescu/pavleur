-- Meetings recorded with Listen, and every finalized transcript line.
CREATE TABLE IF NOT EXISTS meetings (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    mode TEXT NOT NULL DEFAULT 'general',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    ended_at INTEGER,
    recap TEXT,
    notes TEXT
);

CREATE TABLE IF NOT EXISTS meeting_lines (
    id TEXT PRIMARY KEY,
    meeting_id TEXT NOT NULL,
    speaker TEXT NOT NULL DEFAULT 'them',
    text TEXT NOT NULL,
    timestamp INTEGER NOT NULL,
    FOREIGN KEY (meeting_id) REFERENCES meetings(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_meeting_lines_meeting ON meeting_lines(meeting_id, timestamp);
CREATE INDEX IF NOT EXISTS idx_meetings_updated ON meetings(updated_at DESC);
