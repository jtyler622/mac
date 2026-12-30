import { useSyncExternalStore } from "react";

/** Whether Dougy is hidden, remembered on this device. */
const KEY = "sesh-buddy-hidden";
const EVENT = "sesh-buddy";
let memory = false; // for browsers that block storage

const read = () => {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return memory;
  }
};

export function setBuddyHidden(hidden: boolean) {
  memory = hidden;
  try {
    if (hidden) localStorage.setItem(KEY, "1");
    else localStorage.removeItem(KEY);
  } catch {}
  window.dispatchEvent(new Event(EVENT));
}

function listen(changed: () => void) {
  window.addEventListener(EVENT, changed);
  window.addEventListener("storage", changed);
  return () => {
    window.removeEventListener(EVENT, changed);
    window.removeEventListener("storage", changed);
  };
}

/** null while the page is still loading. */
export const useBuddyHidden = () => useSyncExternalStore<boolean | null>(listen, read, () => null);
