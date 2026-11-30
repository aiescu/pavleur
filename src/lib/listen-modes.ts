// Listen modes, response triggers and follow-up actions for the Listen overlay.
// Prompts here are written for Pavleur.

export type ListenModeId = "general" | "interview" | "coding" | "translate" | "meeting";

export interface ListenMode {
  id: ListenModeId;
  name: string;
  /** null = use the system prompt the user selected (General). */
  prompt: string | null;
}

export const LISTEN_MODES: ListenMode[] = [
  { id: "general", name: "General", prompt: null },
  {
    id: "interview",
    name: "Interview",
    prompt: `You help the user during a job interview or a practice interview.
The transcript lines marked "Them" come from the interviewer; lines marked "Me" come from the user.
When the interviewer asks something, give the user an answer they can say out loud:
- Start with a one-sentence direct answer.
- Then 2-4 short bullet points with supporting detail or an example (use STAR for behavioural questions: situation, task, action, result).
- Use first person, plain spoken language, no filler.
If background about the user (resume, job description) is included, use it and never invent experience the user does not have.`,
  },
  {
    id: "coding",
    name: "Coding",
    prompt: `You help the user during a technical or coding discussion.
For a coding question: restate the problem in one line, give the approach and its time/space complexity, then a short, correct code solution in the language mentioned (default: Python), then one or two edge cases to mention.
For a system-design question: list requirements to confirm, a high-level design, the main trade-offs, and how it scales.
Keep it compact; the user is reading while talking.`,
  },
  {
    id: "translate",
    name: "Translate",
    prompt: `You translate the conversation for the user.
Translate the most recent transcript lines into the user's reply language (English unless the user's settings say otherwise).
Output only the translation, one line per speaker turn, keeping "Them:"/"Me:" labels. If the lines are already in the target language, translate them into the other language that appears in the conversation instead.`,
  },
  {
    id: "meeting",
    name: "Meeting",
    prompt: `You help the user follow a work meeting.
From the transcript, answer what was asked if a question was addressed to the user; otherwise keep the user up to date: what is being discussed now, any decision made, and any task that was assigned (who, what, when).
Be brief: a few bullet points, no preamble.`,
  },
];

export type ResponseTrigger = "question" | "every" | "manual" | "transcribe";

export const RESPONSE_TRIGGERS: { id: ResponseTrigger; label: string; hint: string }[] = [
  { id: "question", label: "On questions", hint: "Answers when someone asks something" },
  { id: "every", label: "After every pause", hint: "Answers after each pause (more AI requests)" },
  { id: "manual", label: "Manual", hint: "Only when you press Generate (Ctrl+G)" },
  { id: "transcribe", label: "Transcription only", hint: "No AI, just the transcript" },
];

export interface FollowUpAction {
  label: string;
  instruction: string;
}

/** Built-in follow-ups. Labels match the default quick actions; custom ones are sent as-is. */
export const FOLLOW_UP_INSTRUCTIONS: Record<string, string> = {
  "What should I say?":
    "Based on the conversation so far, tell me exactly what I should say next. Give me the words to say, in first person, short enough to say in under 30 seconds.",
  "Follow-up questions":
    "Suggest 3 smart follow-up questions I could ask the other person right now, based on the conversation. One line each.",
  "Fact-check":
    "Check the factual claims made in the last part of the conversation. For each claim say if it is correct, wrong, or unsure, with a one-line reason. Skip opinions.",
  Recap:
    "Recap the conversation so far: a 2-3 line summary, then decisions made, then action items (who, what, when). Use short bullet points.",
};

export const STORAGE = {
  MODE: "listen_mode",
  TRIGGER: "listen_response_trigger",
} as const;

// Words that start a question in English and Romanian (covers "tell me about..." style prompts too).
const QUESTION_STARTS = [
  "what", "how", "why", "when", "where", "who", "whom", "whose", "which",
  "can you", "could you", "would you", "will you", "do you", "did you", "does", "are you",
  "have you", "has", "is there", "is it", "should", "tell me", "describe", "walk me through",
  "explain", "give me an example", "talk about", "share",
  "ce ", "cum ", "de ce", "când", "cand ", "unde", "cine", "care", "poți", "poti", "ai ", "spune-mi", "povestește", "povesteste",
];

/** Heuristic: does this transcript line look like a question addressed to the user? */
export function isLikelyQuestion(text: string): boolean {
  const t = text.trim().toLowerCase();
  if (!t) return false;
  if (t.includes("?")) return true;
  // check the start of the last sentence, where the question usually is
  const sentences = t.split(/(?<=[.!])\s+/);
  const last = sentences[sentences.length - 1] || t;
  return QUESTION_STARTS.some((w) => last.startsWith(w) || t.startsWith(w));
}

export interface TranscriptLine {
  id: string;
  text: string;
  timestamp: number;
  speaker: "them" | "me";
}

/** Renders the most recent transcript lines for the AI prompt. */
export function formatTranscript(lines: TranscriptLine[], maxChars = 6000): string {
  const out: string[] = [];
  let used = 0;
  for (let i = lines.length - 1; i >= 0; i--) {
    const l = lines[i];
    const row = `${l.speaker === "me" ? "Me" : "Them"}: ${l.text}`;
    if (used + row.length > maxChars) break;
    out.unshift(row);
    used += row.length + 1;
  }
  return out.join("\n");
}


// Smart follow-ups: after each Listen answer the AI suggests up to 4 next requests.
export const SMART_FOLLOWUPS_STORAGE = "listen_smart_followups";

export const SMART_FOLLOWUPS_SYSTEM = `You suggest the next things the user could ask their live assistant during a conversation.
Reply with exactly 4 lines and nothing else. Each line is one short request in the user's voice, at most 8 words, no numbering, no quotes.
Make them specific to this conversation. Mix: a question the user could ask the other person, a deeper or shorter version of the answer, a concrete example, a check of a claim.`;

export function buildFollowupsMessage(transcript: string, answer: string): string {
  const t = transcript.length > 3000 ? transcript.slice(-3000) : transcript;
  return `${t ? `Conversation so far (oldest first):\n${t}\n\n` : ""}The assistant just answered:\n${answer.slice(0, 2500)}\n\nWrite the 4 suggestions now.`;
}

export function parseFollowups(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw
      .replace(/^\s*(?:[-*\u2022]|\d+[.)])\s*/, "")
      .replace(/^["'\u201c]+|["'\u201d]+$/g, "")
      .replace(/\*\*/g, "")
      .trim();
    if (line.length < 3 || line.length > 80) continue;
    const key = line.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(line);
    if (out.length === 4) break;
  }
  return out;
}
