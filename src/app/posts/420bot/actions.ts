"use server";

import { createClient } from "@/lib/supabase/server";
import { botHash } from "@/lib/ai/420bot";

export type SaveState = { ok: boolean; message: string } | null;

export async function saveBot(_: SaveState, form: FormData): Promise<SaveState> {
  const turnOn = form.get("on") === "on";
  const hash = botHash();
  if (turnOn && !hash) return { ok: false, message: "Add the AI key in Amplify and redeploy first, then turn 420Bot on." };
  const number = (name: string, max: number) => Math.min(max, Math.max(0, Math.round(Number(form.get(name)) || 0)));
  const supabase = await createClient();
  const { error } = await supabase.rpc("bot_ai_save", {
    turn_on: turnOn, new_posts_per_day: number("posts", 12), new_replies_per_day: number("replies", 500), new_uses_per_month: number("uses", 100000), my_hash: hash,
  });
  if (error) return { ok: false, message: `That didn't save. (${error.message})` };
  return { ok: true, message: turnOn ? "Saved. 420Bot is on." : "Saved. 420Bot is off." };
}
