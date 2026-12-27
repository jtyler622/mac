import { createClient } from "@/lib/supabase/server";
import { botToken, writeAs420Bot, type BotJob } from "@/lib/ai/420bot";

/**
 * Lets 420Bot do one thing, if there's something to do. Browsers call this when someone opens Posts or
 * comments on a 420Bot post. It takes no input, and the database decides what's due and holds the limits,
 * so calling it more often changes nothing.
 */
export async function POST() {
  const token = botToken();
  if (!token) return Response.json({ did: null });
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("bot_ai_claim", { server_token: token });
  if (error) console.error("420Bot claim failed", error);
  const job = data as BotJob | null;
  if (!job) return Response.json({ did: null });
  const words = await writeAs420Bot(job);
  const { data: did, error: e2 } = await supabase.rpc("bot_ai_finish", {
    server_token: token, job: job.job, outcome: words.outcome, new_title: words.title ?? null, new_body: words.body ?? null,
  });
  if (e2) console.error("420Bot finish failed", e2);
  return Response.json({ did: did === "done" ? job.kind : null });
}
