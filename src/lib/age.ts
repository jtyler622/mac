export const AGE_COOKIE = "ls_age_verified";
export const MIN_AGE = 21;
// Visitors confirm their age again after 30 days.
export const AGE_COOKIE_MAX_AGE = 60 * 60 * 24 * 30;
// The birthday from the age check, kept so sign-up can fill it in.
export const BIRTHDAY_COOKIE = "ls_birthday";

export type Birthday = { year: number; month: number; day: number };

/** Reads a remembered birthday ("YYYY-MM-DD"), or null if it is missing or not 21+. */
export function parseBirthday(value: string | undefined, today: Date = new Date()): Birthday | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? "");
  if (!match) return null;
  const [year, month, day] = match.slice(1).map(Number);
  const age = ageOn(year, month, day, today);
  if (age === null || age < MIN_AGE) return null;
  return { year, month, day };
}

/** Returns the age in whole years on `today`, or null if the date is not real. */
export function ageOn(year: number, month: number, day: number, today: Date = new Date()): number | null {
  if (![year, month, day].every(Number.isInteger)) return null;
  const birth = new Date(Date.UTC(year, month - 1, day));
  if (
    birth.getUTCFullYear() !== year ||
    birth.getUTCMonth() !== month - 1 ||
    birth.getUTCDate() !== day
  ) {
    return null; // e.g. February 30
  }
  if (year < 1900 || birth.getTime() > today.getTime()) return null;
  let age = today.getUTCFullYear() - year;
  const hadBirthday =
    today.getUTCMonth() > month - 1 ||
    (today.getUTCMonth() === month - 1 && today.getUTCDate() >= day);
  if (!hadBirthday) age -= 1;
  return age;
}

/** Only allow redirects back to a path on this site. */
export function safeNextPath(next: unknown): string {
  if (typeof next !== "string" || !next.startsWith("/")) return "/";
  // Read it the way a browser will, and keep only what stays here.
  const here = "https://here.invalid";
  const url = URL.canParse(next, here) ? new URL(next, here) : null;
  if (!url || url.origin !== here || url.pathname.startsWith("//")) return "/";
  return url.pathname + url.search + url.hash;
}
