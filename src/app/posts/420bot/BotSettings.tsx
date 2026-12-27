"use client";

import { startTransition, useActionState } from "react";
import { saveBot } from "./actions";

export type BotStatus = {
  bot_on: boolean; connected: boolean; posts_per_day: number; replies_per_day: number; uses_per_month: number;
  posts_today: number; replies_today: number; uses_this_month: number; last_result: string | null;
};

export default function BotSettings({ status }: { status: BotStatus }) {
  const [state, save, busy] = useActionState(saveBot, null);
  return (
    <form
      className="card bot-settings"
      onSubmit={(e) => {
        // Not action={save}: that resets the form to its old values after saving.
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        startTransition(() => save(form));
      }}
    >
      <label className="bot-switch"><input type="checkbox" name="on" defaultChecked={status.bot_on} /> 420Bot writes with AI</label>
      <label>New posts a day (up to 12)<input type="number" name="posts" min={0} max={12} required defaultValue={status.posts_per_day} /></label>
      <label>Answers to comments a day<input type="number" name="replies" min={0} max={500} required defaultValue={status.replies_per_day} /></label>
      <label>Most AI uses in a month, for posts and answers together<input type="number" name="uses" min={0} required defaultValue={status.uses_per_month} /></label>
      <button type="submit" className="button-primary" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
      <p role="status" className={state && !state.ok ? "form-error" : undefined}>{state?.message ?? ""}</p>
    </form>
  );
}
