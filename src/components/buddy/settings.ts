import { useSyncExternalStore } from "react";

/** What people have told Dougy to do, remembered on this device. */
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
