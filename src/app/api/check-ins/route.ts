import { createClient } from "@supabase/supabase-js";
import { generateVAPIDKeys, sendNotification } from "web-push";
import { SUPABASE_KEY, SUPABASE_URL, supabaseConfigured } from "@/lib/supabase/config";
import { SITE_DOMAIN } from "@/lib/site";

type Due = { log_id: number; method: string; endpoint: string; p256dh: string; auth: string };

/**
 * Sends the "How do you feel?" notifications that are due. Supabase's timer calls this with its password
 * (see supabase/migrations/20261230000151_check_in_notifications.sql); the database checks that password on every step.
 */
export async function POST(request: Request) {
  const pass = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  if (!supabaseConfigured || pass.length < 32) return new Response(null, { status: 401 });
  const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

  type Keys = { public_key: string | null; private_key: string | null };
  const { data, error } = await supabase.rpc("push_keys", { pass });
  if (error) return new Response(null, { status: 401 });
  let keys = (data as Keys[])[0];
  if (!keys?.public_key) {
    // First call ever: make the site's notification keys. If two calls race, the first one saved wins.
    const made = generateVAPIDKeys();
    const { data: saved } = await supabase.rpc("push_keys", { pass, new_public: made.publicKey, new_private: made.privateKey });
    keys = ((saved ?? []) as Keys[])[0];
  }
  if (!keys?.public_key || !keys.private_key) return Response.json({ sent: 0 }, { status: 500 });
  const vapidDetails = { subject: `https://${SITE_DOMAIN}`, publicKey: keys.public_key, privateKey: keys.private_key };

  const { data: rows, error: dueError } = await supabase.rpc("take_due_pushes", { pass });
  if (dueError) {
    console.error("take_due_pushes failed", dueError);
    return Response.json({ sent: 0 }, { status: 500 });
  }
  const gone: string[] = [];
  let sent = 0;
  await Promise.all(
    ((rows ?? []) as Due[]).map(async (d) => {
      // Lock screens are public: no strain names or cannabis words here.
      const message =
        d.method === "edible"
          ? { title: "Quick check-in", body: "Hit, or not yet?" }
          : { title: "How do you feel?", body: "Tap to add it to your journal." };
      try {
        await sendNotification(
          { endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } },
          JSON.stringify({ ...message, url: `/journal/${d.log_id}/feel`, tag: `check-in-${d.log_id}` }),
          { vapidDetails, TTL: 3600, urgency: "high", timeout: 8000 },
        );
        sent++;
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        // The person turned notifications off or removed the app.
        if (status === 404 || status === 410) gone.push(d.endpoint);
        else console.error("notification failed", status, (e as Error).message);
      }
    }),
  );
  if (gone.length) await supabase.rpc("drop_pushes", { pass, gone });
  return Response.json({ sent });
}
