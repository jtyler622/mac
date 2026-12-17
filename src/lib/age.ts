export const AGE_COOKIE = "ls_age_verified";
export const MIN_AGE = 21;
// Visitors confirm their age again after 30 days.
export const AGE_COOKIE_MAX_AGE = 60 * 60 * 24 * 30;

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
  if (typeof next !== "string" || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) {
    return "/";
  }
  return next;
}
