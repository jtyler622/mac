"use client";

import { createContext, useContext, useSyncExternalStore, type ReactNode } from "react";
import CloudSizePicker, { useCloudSize } from "@/components/CloudSizePicker";
import type { CloudList, CloudSize, CloudSizeChoice } from "@/lib/cloud-size";

const Size = createContext<CloudSize>("b");
/** The size every list inside a CloudSizeArea is drawn at. */
export const useAreaSize = () => useContext(Size);

const PHONE = "(max-width: 560px)";
const watchWidth = (changed: () => void) => {
  const q = window.matchMedia(PHONE);
  q.addEventListener("change", changed);
  return () => q.removeEventListener("change", changed);
};

/**
 * One "Clouds per row" picker for a whole page of other people's strain clouds, so the page matches the
 * Strain Journal (JT, 2026-12-30). `count` is the longest list on the page. Auto stops at three per row:
 * four leaves no room for terpenes, and these are strains the viewer doesn't know yet.
 * Phones stop at two per row, picked or not, so there's room to read, notes included (JT, 2026-12-30).
 * `phone` is the server's guess (lib/phone), so a phone's first picture is already right.
 */
export default function CloudSizeArea({ list, initial, count, phone, children }: { list: CloudList; initial: CloudSizeChoice; count: number; phone: boolean; children: ReactNode }) {
  const { size: wide, choice, choose } = useCloudSize(list, initial, count, "c");
  const small = useSyncExternalStore(watchWidth, () => window.matchMedia(PHONE).matches, () => phone);
  const most = <T extends CloudSizeChoice>(s: T) => (small && (s === "c" || s === "d") ? "b" : s);
  const size = most(wide);
  return (
    <Size value={size}>
      <CloudSizePicker choice={most(choice)} onChoose={choose} most={small ? 2 : 4} />
      {children}
    </Size>
  );
}
