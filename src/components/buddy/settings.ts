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
} as const;
export type BuddyName = keyof typeof BUDDIES;

const SHEILA = "sesh-buddy-sheila"; // which one it was last time, so the right one is there straight away
export const showBuddy = (who: BuddyName) => read(SHEILA) !== (who === "sheila") && write(SHEILA, who === "sheila");
/** Which buddy is on the page. Null while the page is still loading. */
export const useBuddy = () => useSyncExternalStore<BuddyName | null>(listen, () => (read(SHEILA) ? "sheila" : "dougy"), () => null);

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
  else showBuddy((data as unknown as { buddies: { name: string } | null } | null)?.buddies?.name === "Sheila" ? "sheila" : "dougy");
}
