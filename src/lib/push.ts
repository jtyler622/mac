import { createClient } from "@/lib/supabase/client";

/** What this browser can do about notifications right now. */
export type PushState = "loading" | "unsupported" | "needs-home-screen" | "blocked" | "off" | "on";

const supported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const isApplePhone = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1);

/** Some browsers only take the key as bytes. */
const toBytes = (key: string) => Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

const current = async () => (await navigator.serviceWorker.getRegistration("/"))?.pushManager.getSubscription() ?? null;

export async function readPushState(): Promise<PushState> {
  // iPhones only offer notifications once the site is on the Home Screen.
  if (!supported()) return isApplePhone() ? "needs-home-screen" : "unsupported";
  if (Notification.permission === "denied") return "blocked";
  return Notification.permission === "granted" && (await current()) ? "on" : "off";
}

/** Asks for permission and remembers this browser. Call it straight from a tap, or browsers refuse to ask. */
export async function turnOnPush(): Promise<{ state: PushState; error?: string }> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return { state: permission === "denied" ? "blocked" : "off" };
  const failed = (error: string) => ({ state: "off" as const, error });
  try {
    const supabase = createClient();
    const { data: key } = await supabase.rpc("push_public_key");
    if (!key) return failed("Notifications aren't ready yet. Please try again in a few minutes.");
    await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
    const registration = await navigator.serviceWorker.ready;
    const sub = (await registration.pushManager.getSubscription())
      ?? (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(key as string) }));
    const { endpoint, keys } = sub.toJSON();
    const { error } = await supabase.rpc("save_push", { push_endpoint: endpoint, push_p256dh: keys?.p256dh, push_auth: keys?.auth });
    if (error) {
      await sub.unsubscribe();
      return failed("We couldn't turn on notifications in this browser.");
    }
    return { state: "on" };
  } catch {
    return failed("We couldn't turn on notifications in this browser.");
  }
}

/** Forgets this browser: from Settings, and when signing out, so the next person here doesn't get them. */
export async function turnOffPush() {
  if (!supported()) return;
  const sub = await current();
  if (!sub) return;
  await createClient().rpc("remove_push", { push_endpoint: sub.endpoint });
  await sub.unsubscribe();
}
