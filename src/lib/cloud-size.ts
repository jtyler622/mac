/**
 * How big the strain clouds are in a list (JT's sketch, 2026-12-18):
 * a = one per row, the full cloud; b = two per row, strain, terpenes, feelings and hearts;
 * c = three per row, strain, terpenes and hearts; d = four per row, strain and hearts.
 */
export type CloudSize = "a" | "b" | "c" | "d";
export type CloudSizeChoice = CloudSize | "auto";

export const CLOUD_SIZES: { size: CloudSize; perRow: number }[] = [
  { size: "a", perRow: 1 },
  { size: "b", perRow: 2 },
  { size: "c", perRow: 3 },
  { size: "d", perRow: 4 },
];

/** The most clouds each size holds before "auto" steps down to the next one. */
const AUTO_LIMITS: [CloudSize, number][] = [["a", 2], ["b", 8], ["c", 24]];

/** Clouds shrink as a list grows, and grow again when it gets shorter. */
export function autoCloudSize(count: number, smallest: CloudSize = "d"): CloudSize {
  const size = AUTO_LIMITS.find(([, most]) => count <= most)?.[0] ?? "d";
  return size > smallest ? smallest : size;
}

export const cloudsPerRow = (size: CloudSize) => CLOUD_SIZES.find((s) => s.size === size)!.perRow;

export type CloudList = "journal" | "try" | "feed" | "friends" | "posts";

/** Each list remembers its own size, in a cookie so the page is drawn right the first time. */
export const cloudSizeCookie = (list: CloudList) => `ls_clouds_${list}`;

export function readCloudSize(value: string | undefined): CloudSizeChoice {
  return CLOUD_SIZES.find((s) => s.size === value)?.size ?? "auto";
}
