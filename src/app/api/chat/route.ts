import Anthropic from "@anthropic-ai/sdk";
import { createClient } from "@/lib/supabase/server";
import { readTurns, type ChatLine } from "@/lib/ai/chat";
import { freeAnswer, type StrainFacts } from "@/lib/ai/free-answers";
import { memberNotes, siteGuide } from "@/lib/ai/site-guide";
import type { LibraryTerpene } from "@/lib/terpenes";

const SORRY = "Something went wrong on our side. Please try again in a minute.";
const CANT = "I can't help with that one. Try asking about terpenes, how a strain might feel, or how the site works.";

const NO_ANSWER = "I don't have an answer for that one yet. Do any of these help?";

/** A whole reply at once, for answers that didn't need the AI. */
const reply = (lines: ChatLine[]) =>
  new Response(lines.map((l) => JSON.stringify(l) + "\n").join(""), {
    headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" },
  });

const sameName = (a: string, b: string) => {
  const bare = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
  return bare(a) === bare(b);
};

/** What our lab results and logs say about the strain with exactly this name. */
async function findStrain(supabase: Awaited<ReturnType<typeof createClient>>, name: string): Promise<StrainFacts | null> {
  const { data } = await supabase.rpc("search_strains", { query: name, max_results: 5 });
  const strain = ((data ?? []) as { id: number; name: string }[]).find((s) => sameName(s.name, name));
  if (!strain) return null;
  const { data: facts } = await supabase.rpc("strain_facts", { strain_ids: [strain.id] });
  const f = ((facts ?? []) as { terpenes: { name: string }[]; effects: string[] }[])[0];
  return { name: strain.name, terpenes: (f?.terpenes ?? []).map((t) => t.name), effects: f?.effects ?? [] };
}

const no = (message: string, status: number) => Response.json({ message }, { status });

export async function POST(request: Request) {
  // Other websites can't ask questions using a member's sign-in.
  if (request.headers.get("sec-fetch-site") === "cross-site") return no("Not allowed.", 403);
  const turns = readTurns(await request.json().catch(() => null));
  if (!turns) return no("That message didn't come through. Please try again.", 400);

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) return no("Please sign in to chat.", 401);

  const { data: rows, error: libraryError } = await supabase.rpc("terpene_library");
  if (libraryError) console.error("chat terpene facts failed", libraryError);
  const library = (rows ?? []) as LibraryTerpene[];

  // Our own written answers come first: they're free and don't count toward anyone's limit.
  const free = await freeAnswer(turns, {
    library,
    strain: (name) => findStrain(supabase, name),
    strainsHighIn: async (terpene) => {
      const { data } = await supabase.rpc("strains_high_in", { terpene, max_results: 6 });
      return ((data ?? []) as { name: string }[]).map((s) => s.name);
    },
  });
  if (free.sure) return reply([{ type: "text", text: free.text }, { type: "done" }]);
  const offerRelated = (message: string) =>
    reply([{ type: "text", text: message }, { type: "related", questions: free.related }, { type: "done" }]);
  // Without a key the AI is simply off, and the closest questions are offered instead.
  if (!process.env.ANTHROPIC_API_KEY) return offerRelated(NO_ANSWER);

  // Counts this question and says no when a limit is reached, before any money is spent.
  const { data, error } = await supabase.rpc("ai_chat_start");
  const start = (data as { status: string; model: string; questions_left: number }[] | null)?.[0];
  if (error || !start) {
    console.error("chat limit check failed", error);
    return no(SORRY, 500);
  }
  if (start.status === "no_profile") return no("Please finish setting up your account first.", 403);
  if (start.status !== "ok") return offerRelated(NO_ANSWER);

  const stream = new Anthropic().beta.messages.stream(
    {
      model: start.model,
      // Thinking counts toward this too. It caps what a single answer can cost.
      max_tokens: 3000,
      output_config: { effort: "low" },
      system: [
        { type: "text", text: siteGuide(library), cache_control: { type: "ephemeral" } },
        { type: "text", text: memberNotes(library) },
      ],
      messages: turns.map((t) => ({ role: t.role, content: t.text })),
      // If a safety filter stops an everyday question by mistake, another model can answer it.
      // (Haiku has no backup model, so there it simply stays declined.)
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    },
    { signal: request.signal },
  );

  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (line: ChatLine) => controller.enqueue(encoder.encode(JSON.stringify(line) + "\n"));
      try {
        let said = false;
        for await (const event of stream) {
          if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
            said = true;
            send({ type: "text", text: event.delta.text });
          }
        }
        const final = await stream.finalMessage();
        if (final.stop_reason === "refusal") send({ type: "error", message: CANT });
        else if (!said) send({ type: "error", message: SORRY });
        else {
          if (final.stop_reason === "max_tokens") send({ type: "text", text: "… (I ran out of room. Ask me to keep going.)" });
          send({ type: "done", left: start.questions_left });
        }
      } catch (e) {
        if (request.signal.aborted) return;
        if (e instanceof Anthropic.RateLimitError) send({ type: "error", message: "Lots of people are asking right now. Please try again in a minute." });
        else {
          // Status and message only: never log what a member asked.
          console.error("chat answer failed", e instanceof Anthropic.APIError ? `${e.status} ${e.message}` : e);
          send({ type: "error", message: SORRY });
        }
      } finally {
        try {
          controller.close();
        } catch {} // already closed: the member left the page
      }
    },
    cancel() {
      stream.abort();
    },
  });
  return new Response(body, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" } });
}
