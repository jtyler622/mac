/**
 * Reads lab results out of the data a report page carries for its own scripts. Many QR-code report pages
 * are apps: the visible table is drawn in the browser, and the numbers only exist as JSON in the page.
 */

const MAX_JSON = 4_000_000;

function parse(text: string): unknown {
  try {
    return text.length <= MAX_JSON ? JSON.parse(text) : undefined;
  } catch {
    return undefined;
  }
}

/** The end of the JSON object or list that starts at `from`, minding quotes. */
function closing(text: string, from: number): number {
  let depth = 0;
  let quoted = false;
  for (let i = from; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === "\\") i++;
      else if (c === '"') quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === "{" || c === "[") depth++;
    else if ((c === "}" || c === "]") && --depth === 0) return i;
  }
  return -1;
}

/** Every sizeable JSON value inside a stretch of script text. */
function jsonIn(text: string): unknown[] {
  const out: unknown[] = [];
  let tries = 0;
  for (let i = 0; i < text.length && tries < 400; i++) {
    if (text[i] !== "{" && text[i] !== "[") continue;
    if (!/^[{[]\s*["{[]/.test(text.slice(i, i + 40))) continue;
    tries++;
    const end = closing(text, i);
    if (end < 0) continue;
    const value = parse(text.slice(i, end + 1));
    if (value !== undefined) {
      out.push(value);
      i = end;
    }
  }
  return out;
}

export function embeddedData(html: string): unknown[] {
  const out: unknown[] = [];
  let flight = "";
  for (const m of html.slice(0, MAX_JSON).matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) {
    const body = m[1].trim();
    if (!body) continue;
    // Next.js pages send their data in quoted pieces that only make sense joined together.
    const piece = /^self\.__next_f\.push\(([\s\S]*)\)\s*;?$/.exec(body);
    if (piece) {
      const part = parse(piece[1]);
      if (Array.isArray(part) && typeof part[1] === "string") flight += part[1];
      continue;
    }
    const whole = parse(body);
    if (whole !== undefined) out.push(whole);
    else out.push(...jsonIn(body));
  }
  if (flight) out.push(...jsonIn(flight));
  return out;
}

export type Pair = { label: string; value: string };

const NAME_KEY = /^(name|label|title|analyte|analytename|compound|terpene|displayname|testname|test_?type(name)?|key)$/i;
const VALUE_KEY = /(percent|pct)/i;
const PLAIN_VALUE_KEY = /^(value|result|amount|quantity|concentration|level|testresult(level|quantity)?|labtestresult)$/i;

/**
 * Flattens the data to "label, value" pairs: {name: "β-Myrcene", percent: 0.91} and {"β-Myrcene": 0.91}
 * both become one. A plain value keeps its unit, so mg/g isn't mistaken for a percentage.
 */
export function pairsIn(data: unknown[]): Pair[] {
  const out: Pair[] = [];
  let seen = 0;
  // "alpha_pinene" and "alphaPinene" read as "alpha-pinene".
  const words = (k: string) => k.replace(/_/g, "-").replace(/([a-z])([A-Z])/g, "$1-$2");
  const visit = (v: unknown, depth: number) => {
    if (depth > 40 || seen++ > 200_000 || v === null || typeof v !== "object") return;
    if (Array.isArray(v)) {
      for (const x of v) visit(x, depth + 1);
      return;
    }
    const entries = Object.entries(v);
    const text = (x: unknown) => (typeof x === "string" || typeof x === "number" ? String(x) : null);
    const name = entries.find(([k, x]) => NAME_KEY.test(k) && typeof x === "string")?.[1] as string | undefined;
    const pct = entries.find(([k, x]) => VALUE_KEY.test(k) && text(x) !== null);
    const plain = entries.find(([k, x]) => PLAIN_VALUE_KEY.test(k) && text(x) !== null);
    if (name && pct) out.push({ label: name, value: /%/.test(text(pct[1])!) ? text(pct[1])! : `${text(pct[1])}%` });
    else if (name && plain) {
      const unit = entries.find(([k, x]) => /unit/i.test(k) && typeof x === "string")?.[1] as string | undefined;
      out.push({ label: name, value: `${text(plain[1])}${unit ? ` ${unit}` : ""}` });
    }
    for (const [k, x] of entries) {
      const t = text(x);
      if (t !== null) out.push({ label: words(k), value: t });
      else {
        // { brand: { name: "Acme" } }
        const inner = x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>).name : null;
        if (typeof inner === "string") out.push({ label: words(k), value: inner });
        visit(x, depth + 1);
      }
    }
  };
  for (const d of data) visit(d, 0);
  return out;
}
