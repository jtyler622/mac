/**
 * Dates on a strain entry can be loose (JT, 2026-12-18): a full date, just a
 * month and year ("March 2024", "3/2024"), a season ("summer '97") or a year.
 * Loose dates are kept as typed for showing, plus a rough date for sorting.
 */
export type LooseDate = {
  /** YYYY-MM-DD, used for sorting (the first day of the month, season or year). */
  date: string;
  /** What to show instead of the date, as typed; null for an exact day. */
  label: string | null;
};

export const LOOSE_DATE_MAX = 30;
export const LOOSE_DATE_EXAMPLES = "3/14/24, March 2024 or summer '97";

const MONTH_NAMES = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
/** "mar", "march", "sept" -> 3, 3, 9; 0 if it isn't a month. */
function monthNumber(word: string) {
  if (word === "sept") return 9;
  const i = MONTH_NAMES.findIndex((n) => n === word || n.slice(0, 3) === word);
  return i + 1;
}
const SEASONS: Record<string, number> = { winter: 1, spring: 4, summer: 7, fall: 10, autumn: 10 };

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

/** "97" -> 1997, "24" -> 2024 (two-digit years up to this year are 20xx). */
function fullYear(raw: string, thisYear: number): number {
  const n = Number(raw.replace(/^'/, ""));
  if (raw.replace(/^'/, "").length > 2) return n;
  return 2000 + n <= thisYear ? 2000 + n : 1900 + n;
}

function realDay(y: number, m: number, d: number) {
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

/**
 * Reads what someone typed in the Date line. `today` is YYYY-MM-DD in their own
 * time zone. Returns null when it can't be read or is in the future.
 */
export function parseLooseDate(input: string, today: string): LooseDate | null {
  const text = input.trim().replace(/\s+/g, " ");
  if (!text || text.length > LOOSE_DATE_MAX) return null;
  const thisYear = Number(today.slice(0, 4));
  const lower = text.toLowerCase();
  let out: LooseDate | null = null;

  if (lower === "today") out = { date: today, label: null };
  let m: RegExpMatchArray | null;
  // 2024-03-14
  if (!out && (m = lower.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) {
    const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
    if (realDay(y, mo, d)) out = { date: iso(y, mo, d), label: null };
  }
  // 3/14/24, 3-14-2024, 3.14.24
  if (!out && (m = lower.match(/^(\d{1,2})[/.-](\d{1,2})[/.-]('?\d{2}|\d{4})$/))) {
    const [mo, d, y] = [Number(m[1]), Number(m[2]), fullYear(m[3], thisYear)];
    if (realDay(y, mo, d)) out = { date: iso(y, mo, d), label: null };
  }
  // 3/2024, 03/24 (month and year)
  if (!out && (m = lower.match(/^(\d{1,2})[/.-]('?\d{2}|\d{4})$/))) {
    const [mo, y] = [Number(m[1]), fullYear(m[2], thisYear)];
    if (mo >= 1 && mo <= 12) out = { date: iso(y, mo, 1), label: text };
  }
  // March 2024, Mar '24, march of 97, March 14 2024, March 14, 2024
  if (!out && (m = lower.match(/^([a-z]+)\.?(?: (\d{1,2})(?:st|nd|rd|th)?,?)?(?: of)? ('?\d{2}|\d{4})$/))) {
    const mo = monthNumber(m[1]);
    const season = SEASONS[m[1]];
    const y = fullYear(m[3], thisYear);
    if (mo > 0) {
      if (m[2]) {
        if (realDay(y, mo, Number(m[2]))) out = { date: iso(y, mo, Number(m[2])), label: null };
      } else out = { date: iso(y, mo, 1), label: text };
    } else if (season && !m[2]) {
      out = { date: iso(y, season, 1), label: text };
    }
  }
  // 2019, '97
  if (!out && (m = lower.match(/^(\d{4}|'\d{2})$/))) out = { date: iso(fullYear(m[1], thisYear), 1, 1), label: text };

  if (!out) return null;
  const year = Number(out.date.slice(0, 4));
  if (year < 1900 || out.date > today) return null;
  return out;
}

/** 3/14/24 style for an exact day. */
export function shortDay(isoDate: string) {
  const [y, m, d] = isoDate.split("-").map(Number);
  return `${m}/${d}/${String(y).slice(-2)}`;
}

/** What the Date line shows for a saved entry. */
export function showLooseDate(isoDate: string, label: string | null | undefined) {
  return label || shortDay(isoDate);
}
