/** Shared by the chat window and the server, so both agree on sizes and message shapes. */
/** `related` are questions offered as buttons under a reply. Only the browser keeps them. */
export type ChatTurn = { role: "user" | "assistant"; text: string; related?: string[] };

export const MAX_QUESTION = 800;
/** Older turns are left out of each request to keep every answer cheap. */
export const MAX_TURNS = 12;
const MAX_ANSWER = 6000;

/** One line of the server's streamed reply (newline-separated JSON). */
export type ChatLine =
  | { type: "text"; text: string }
  | { type: "related"; questions: string[] }
  /** `left` is missing for free answers, which don't use up a question. */
  | { type: "done"; left?: number }
  | { type: "error"; message: string };

/** Checks what the browser sent. Returns the recent turns, starting and ending with the member's own words, or null. */
export function readTurns(body: unknown): ChatTurn[] | null {
  const raw = (body as { turns?: unknown } | null)?.turns;
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 200) return null;
  const turns: ChatTurn[] = [];
  for (const t of raw.slice(-MAX_TURNS)) {
    const { role, text } = (t ?? {}) as Partial<ChatTurn>;
    if ((role !== "user" && role !== "assistant") || typeof text !== "string" || !text.trim()) return null;
    if (text.length > (role === "user" ? MAX_QUESTION : MAX_ANSWER)) return null;
    turns.push({ role, text: text.trim() });
  }
  while (turns.length && turns[0].role !== "user") turns.shift();
  return turns.at(-1)?.role === "user" ? turns : null;
}
