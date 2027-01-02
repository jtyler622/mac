import { useSyncExternalStore } from "react";
import { createClient } from "@/lib/supabase/client";

/** What people have told their buddy to do, remembered on this device. */
const HIDDEN = "sesh-buddy-hidden";
const STAY = "sesh-buddy-stay";
const EVENT = "sesh-buddy";
const memory: Record<string, boolean> = {}; // for browsers that block storage

const read = (key: string) => {
  try {
    return localStorage.getItem(key) === "1";
  } catch {
    return memory[key] ?? false;
  }
};

function write(key: string, on: boolean) {
  memory[key] = on;
  try {
    if (on) localStorage.setItem(key, "1");
    else localStorage.removeItem(key);
  } catch {}
  window.dispatchEvent(new Event(EVENT));
}

export const setBuddyHidden = (hidden: boolean) => write(HIDDEN, hidden);
export const setBuddyStay = (stay: boolean) => write(STAY, stay);

function listen(changed: () => void) {
  window.addEventListener(EVENT, changed);
  window.addEventListener("storage", changed);
  return () => {
    window.removeEventListener(EVENT, changed);
    window.removeEventListener("storage", changed);
  };
}

/** Whether he's hidden, and whether he was told to stay put. Both are null while the page is still loading. */
export const useBuddyHidden = () => useSyncExternalStore<boolean | null>(listen, () => read(HIDDEN), () => null);
export const useBuddyStay = () => useSyncExternalStore<boolean | null>(listen, () => read(STAY), () => null);

/** The buddies that can be on the page. Dougy is everyone's; the others are swapped for points in Points Place. */
export const BUDDIES = {
  dougy: { name: "Dougy", animal: "orangutan", them: "him" },
  sheila: { name: "Sheila", animal: "turtle", them: "her" },
  mountain: { name: "Indica Mountain", animal: "", them: "him" }, // only on JT's account for now (shop_items.private)
} as const;
export type BuddyName = keyof typeof BUDDIES;

/** The buddy with this name in the database. None picked means Dougy. */
export const buddyNamed = (name: string | null | undefined): BuddyName =>
  (Object.keys(BUDDIES) as BuddyName[]).find((b) => BUDDIES[b].name === name) ?? "dougy";

// Which one it was last time, so the right one is there straight away. Nothing is saved for Dougy.
const keyFor = (who: BuddyName) => `sesh-buddy-${who}`;
const OTHERS = (Object.keys(BUDDIES) as BuddyName[]).filter((b) => b !== "dougy");
const shown = (): BuddyName => OTHERS.find((b) => read(keyFor(b))) ?? "dougy";
export function showBuddy(who: BuddyName) {
  for (const b of OTHERS) if (read(keyFor(b)) !== (b === who)) write(keyFor(b), b === who);
}
/** Which buddy is on the page. Null while the page is still loading. */
export const useBuddy = () => useSyncExternalStore<BuddyName | null>(listen, shown, () => null);

/** Saves who is on this member's page (null = Dougy) and brings them out, also when the buddy was hidden. False if it didn't save. */
export async function pickBuddy(id: number | null, name: string | null) {
  const { data, error } = await createClient().rpc("set_buddy", { buddy: id });
  if (error || data !== "ok") return false;
  showBuddy(buddyNamed(name));
  setBuddyHidden(false);
  return true;
}

let checkedFor: string | null | undefined;
/** Looks up which buddy this member picked, once per visit. Visitors have Dougy. */
export async function checkBuddy() {
  const supabase = createClient();
  const { data: auth } = await supabase.auth.getSession();
  const id = auth.session?.user.id ?? null;
  if (id === checkedFor) return;
  checkedFor = id;
  if (!id) return void showBuddy("dougy");
  const { data, error } = await supabase.from("profiles").select("buddies (name)").eq("id", id).maybeSingle();
  if (error) checkedFor = undefined; // try again on the next page
  else showBuddy(buddyNamed((data as unknown as { buddies: { name: string } | null } | null)?.buddies?.name));
}
