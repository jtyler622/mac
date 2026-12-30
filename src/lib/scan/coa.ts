import Anthropic from "@anthropic-ai/sdk";
import { embeddedData, pairsIn, type Pair } from "./embedded";
import { readRetailId } from "./retail-id";
import { safeFetch, type Fetched } from "./safeFetch";

/**
 * Reads a cannabis lab report (COA) from the link on a package's QR code, or from a photo of the label.
 * Without an AI key it reads PDF or web-page text with simple rules (terpene name, then its %).
 * With ANTHROPIC_API_KEY set on the server, the AI reads the whole report or photo, which also works
 * for scanned (picture-only) PDFs and label photos.
 */

export type ScannedTerpene = { name: string; percent: number | null };
export type ScanResult = {
  sourceUrl: string | null;
  coaUrl: string | null;
  strain: string | null;
  brand: string | null;
  testedOn: string | null; // YYYY-MM-DD
  batch: string | null;
  terpenes: ScannedTerpene[]; // highest first
  method: "ai" | "text" | "link";
  note: string | null;
};

/** How each of our terpenes is written on lab reports. Order matters: Beta-Caryophyllene before "Caryophyllene oxide" is excluded. */
const ALIASES: Record<string, RegExp> = {
  Myrcene: /\b(?:β|beta|b)?[\s-]*myrcene\b/i,
  Limonene: /\b(?:d-|\(r\)-|r-)?limonene\b/i,
  Linalool: /\blinalool\b/i,
  "Alpha-Pinene": /\b(?:α|alpha|a)[\s-]*pinene\b/i,
  "Beta-Pinene": /\b(?:β|beta|b)[\s-]*pinene\b/i,
  Terpinolene: /\bterpinolene\b/i,
  "Beta-Caryophyllene": /\b(?:β|beta|b|trans|\(e\))?[\s-]*caryophyllene\b(?![\s-]*oxide)/i,
  Humulene: /\b(?:α|alpha|a)?[\s-]*humulene\b/i,
  Ocimene: /\b(?:β|beta|b|cis|trans|\(e\)|\(z\))?[\s-]*ocimene\b/i,
  Bisabolol: /\b(?:α|alpha|a)?[\s-]*bisabolol\b/i,
  Borneol: /\b(?:iso)?borneol\b/i,
  Phytol: /\bphytol\b/i,
  Eucalyptol: /\b(?:eucalyptol|1,8-cineole|cineole)\b/i,
  Sabinene: /\bsabinene(?![\s-]*hydrate)\b/i,
  Camphene: /\bcamphene\b/i,
  Cedrene: /\b(?:α|alpha|a)?[\s-]*cedrene\b/i,
  "Delta-3-Carene": /\b(?:δ|delta|d)?[\s-]*3[\s-]*carene\b|\b3-carene\b|\bcarene\b/i,
  Elemene: /\b(?:β|beta|δ|delta|γ|gamma)?[\s-]*elemene\b/i,
  Fenchol: /\b(?:fenchol|fenchyl alcohol|fenchone)\b/i,
  Geraniol: /\bgeraniol\b/i,
  Guaiol: /\bguaiol\b/i,
  Nerolidol: /\b(?:cis|trans)?[\s-]*nerolidol\b/i,
  Phellandrene: /\b(?:α|alpha|β|beta)?[\s-]*phellandrene\b/i,
  Selinene: /\b(?:α|alpha|β|beta)?[\s-]*selinene\b/i,
  Terpineol: /\b(?:α|alpha|a)?[\s-]*terpineol\b/i,
};

export const TERPENE_NAMES = Object.keys(ALIASES);

const NUM = /(?<![\w.])(\d{1,3}(?:\.\d+)?|\.\d+)(?![\w.])/g;

/** Picks the percentage from one line of a terpene table, e.g. "β-Myrcene 0.0100 0.512 5.12" -> 0.512. */
export function percentFromLine(rest: string): number | null {
  const withPct = /(\d{1,2}(?:\.\d+)?|\.\d+)\s*%/.exec(rest);
  if (withPct) return Number(withPct[1]);
  // "ND" / "<LOQ" anywhere on the row means not detected (the numbers before it are detection limits).
  if (/(^|\s)(nd|<\s*loq|<\s*lod|bql|not detected)(\s|$)/i.test(rest)) return null;
  const nums = [...rest.matchAll(NUM)].map((m) => Number(m[1])).filter((n) => Number.isFinite(n) && n > 0);
  if (nums.length === 0) return null;
  // % and mg/g side by side (mg/g is 10x the %): take the %. Check the biggest values first.
  const desc = [...nums].sort((a, b) => b - a);
  for (const a of desc) if (desc.some((b) => b !== a && Math.abs(b - a * 10) <= Math.max(0.0015, a * 0.2))) return a;
  if (/mg\s*\/\s*g/i.test(rest) && nums.length === 1) return nums[0] / 10;
  const plausible = nums.filter((n) => n <= 10);
  if (plausible.length === 0) return null;
  // Detection limits are tiny and come first; the result is usually the largest plausible value.
  return Math.max(...plausible);
}

const GREEK: Record<string, string> = { "α": "alpha", "β": "beta", "ß": "beta", "γ": "gamma", "δ": "delta", "Δ": "delta" };
/** "α-Pinene" -> "alpha-Pinene": Greek letters don't count as letters to the patterns above. */
const plainGreek = (s: string) => s.replace(/[αβßγδΔ]/g, (c) => GREEK[c]);

/** A line that is only a result, like "0.91%", "9.1 mg/g" or "ND". */
const ONLY_VALUE = /^(?:[<>]?\s*(?:\d{1,3}(?:\.\d+)?|\.\d+)\s*(?:%|mg\s*\/\s*g)?|nd|<\s*lo[qd]|bql|not detected)$/i;

export function terpenesFromText(raw: string): ScannedTerpene[] {
  const split = plainGreek(raw).split(/\r?\n/).map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
  // Web pages often put the name and its number on separate lines: join them back into one row.
  const lines: string[] = [];
  for (const l of split) {
    if (ONLY_VALUE.test(l) && lines.length) lines[lines.length - 1] += ` ${l}`;
    else lines.push(l);
  }
  const found = new Map<string, number | null>();
  for (const line of lines) {
    if (/\btotal\b/i.test(line) && !/caryophyllene|myrcene|limonene/i.test(line)) continue;
    for (const [name, re] of Object.entries(ALIASES)) {
      const m = re.exec(line);
      if (!m) continue;
      const after = line.slice(m.index + m[0].length);
      const pct = percentFromLine(after);
      const prev = found.get(name);
      if (prev === undefined || (pct !== null && (prev === null || pct > prev))) found.set(name, pct);
    }
  }
  return [...found.entries()]
    .filter(([, p]) => p === null || (p > 0 && p <= 10))
    .filter(([, p]) => p !== null) // only terpenes the report actually measured
    .sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))
    .map(([name, percent]) => ({ name, percent: percent === null ? null : Math.round(percent * 1000) / 1000 }));
}

const MONTHS = "jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec";
export function dateNear(text: string): string | null {
  const label = /(date\s*(?:tested|of\s*analysis|completed|reported|released)|tested\s*(?:on|date)?|completed|reported|analy[sz]ed)\s*[:\-]?\s*/i;
  const m = label.exec(text);
  const scope = m ? text.slice(m.index + m[0].length, m.index + m[0].length + 40) : "";
  for (const s of [scope, text]) {
    let d: Date | null = null;
    const iso = /(20\d\d)-(\d\d)-(\d\d)/.exec(s);
    const us = /(\d{1,2})\/(\d{1,2})\/(20\d\d|\d\d)\b/.exec(s);
    const word = new RegExp(`\\b(${MONTHS})[a-z]*\\.?\\s+(\\d{1,2}),?\\s+(20\\d\\d)`, "i").exec(s);
    if (iso) d = new Date(Date.UTC(+iso[1], +iso[2] - 1, +iso[3]));
    else if (us) d = new Date(Date.UTC(us[3].length === 2 ? 2000 + +us[3] : +us[3], +us[1] - 1, +us[2]));
    else if (word) d = new Date(Date.UTC(+word[3], MONTHS.split("|").indexOf(word[1].slice(0, 3).toLowerCase()), +word[2]));
    if (d && !Number.isNaN(d.getTime()) && d.getUTCFullYear() >= 2015 && d.getTime() <= Date.now() + 86400000) {
      return d.toISOString().slice(0, 10);
    }
  }
  return null;
}

function field(text: string, labels: string): string | null {
  const label = `(?:^|\\n)[ \\t]*(?:${labels})(?:[ \\t]*(?:#|no\\.?|id|number|name))?[ \\t]*`;
  const m =
    new RegExp(`${label}[:\\-][ \\t]*([^\\n]{2,80})`, "i").exec(text) ??
    // The label on a line of its own, and the answer on the next one.
    new RegExp(`${label}:?[ \\t]*\\n\\s*([^\\n]{2,80})`, "i").exec(text);
  return m ? m[1].trim().replace(/\s{2,}.*$/, "") || null : null;
}

/** The type and size at the end of a product name, e.g. "3.5g Flower". */
const SIZE_OR_TYPE = /\b(?:\d+(?:\.\d+)?\s*(?:g|mg|oz|pk|pack)|flower|pre-?rolls?|vapes?|cart(?:ridge)?s?|eighth|smalls|gumm(?:y|ies)|rosin|resin|edibles?)\b/i;

/** Packages name products "Brand - Strain - 3.5g Flower" (also with | between). Null when it isn't written that way. */
export function splitProduct(name: string): { brand: string; strain: string } | null {
  const parts = name.split(/\s+[-–—|]\s+|\s*\|\s*/).map((p) => p.trim()).filter(Boolean);
  if (parts.length < 3 || SIZE_OR_TYPE.test(parts[0]) || SIZE_OR_TYPE.test(parts[1])) return null;
  if (!parts.slice(2).some((p) => SIZE_OR_TYPE.test(p))) return null;
  return { brand: parts[0].slice(0, 80), strain: parts[1].slice(0, 80) };
}

type Details = Omit<ScanResult, "sourceUrl" | "coaUrl" | "method" | "note">;

/** Splits the brand out of the product's name when the report has no separate brand. */
function tidy(d: Details): Details {
  const split = d.strain ? splitProduct(d.strain) : null;
  return split ? { ...d, strain: split.strain, brand: d.brand ?? split.brand } : d;
}

export function readText(text: string): Details {
  return tidy({
    strain: field(text, "sample|product|strain|item"),
    brand: field(text, "brand|producer|processor|manufacturer|client|licensee"),
    testedOn: dateNear(text),
    batch: field(text, "batch|lot")?.split(/\s/)[0] ?? null,
    terpenes: terpenesFromText(text),
  });
}

/** Reads the data a page carries for its own scripts, for pages that draw the report in the browser. */
export function readPairs(pairs: Pair[]): Details {
  const pick = (re: RegExp, ok: (v: string) => boolean = () => true) =>
    pairs.find((p) => re.test(p.label.replace(/[\s_-]/g, "")) && p.value.trim().length >= 2 && p.value.length <= 100 && !/^https?:/.test(p.value) && ok(p.value))?.value.trim() ?? null;
  const day = /^\d{4}-\d{2}-\d{2}/;
  return tidy({
    strain: pick(/^(strain(name)?)$/i, (v) => /[a-z]/i.test(v)) ?? pick(/^(product|item|sample)(name)?$/i, (v) => /[a-z]{2}/i.test(v)),
    brand: pick(/^(brand|producer|manufacturer)(name)?$/i, (v) => /[a-z]/i.test(v)),
    testedOn: dateNear(pick(/^(test(ed|ing)?(on|at|date)|labtest(ed)?date|date(tested|completed))$/i, (v) => day.test(v)) ?? ""),
    batch: pick(/^((production)?batch|lot)(number|no|id)?$/i, (v) => /\d/.test(v)),
    terpenes: terpenesFromText(pairs.map((p) => `${p.label} ${p.value}`).join("\n")),
  });
}

/** Takes each detail from the first reading that has it. */
function merge(a: Details, b: Details): Details {
  return {
    strain: a.strain ?? b.strain, brand: a.brand ?? b.brand, testedOn: a.testedOn ?? b.testedOn, batch: a.batch ?? b.batch,
    terpenes: a.terpenes.length >= b.terpenes.length ? a.terpenes : b.terpenes,
  };
}

function htmlToText(html: string) {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<(br|\/p|\/div|\/tr|\/li|\/h\d)[^>]*>/gi, "\n")
    .replace(/<\/t[dh]>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&(alpha|beta|gamma|delta);/gi, "$1")
    .replace(/&#x([0-9a-f]{1,6});/gi, (_, n) => String.fromCodePoint(Math.min(parseInt(n, 16), 0x10ffff)))
    .replace(/&#(\d{1,7});/g, (_, n) => String.fromCodePoint(Math.min(Number(n), 0x10ffff)))
    .replace(/[ \t]+/g, " ");
}

/** Links on a COA web page that look like the report PDF itself. */
function pdfLinks(html: string, base: string): string[] {
  const out: string[] = [];
  for (const m of html.matchAll(/href\s*=\s*["']([^"']+)["']/gi)) {
    const href = m[1].replace(/&amp;/g, "&");
    if (!/\.pdf(\?|#|$)|\/coa|certificate|download/i.test(href)) continue;
    try {
      const u = new URL(href, base);
      if (u.protocol === "https:" || u.protocol === "http:") out.push(u.toString());
    } catch {}
  }
  return [...new Set(out)].sort((a, b) => Number(/\.pdf/i.test(b)) - Number(/\.pdf/i.test(a))).slice(0, 3);
}

const isPdf = (f: Fetched) => f.contentType.includes("pdf") || f.body.subarray(0, 5).toString() === "%PDF-";

async function pdfText(body: Buffer): Promise<string> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const doc = await getDocumentProxy(new Uint8Array(body));
  const { text } = await extractText(doc, { mergePages: true });
  return text;
}

// ---------- AI reading (only when the server has ANTHROPIC_API_KEY) ----------

export const aiReady = () => Boolean(process.env.ANTHROPIC_API_KEY);

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["strain", "brand", "tested_on", "batch", "terpenes"],
  properties: {
    strain: { type: ["string", "null"], description: "Strain or product name without the brand, e.g. 'Blue Dream'." },
    brand: { type: ["string", "null"], description: "Brand or producer/processor that made the product." },
    tested_on: { type: ["string", "null"], description: "Date the lab tested or released the report, YYYY-MM-DD." },
    batch: { type: ["string", "null"], description: "Batch or lot number." },
    terpenes: {
      type: "array",
      description: "Every terpene the report measured above zero, highest first.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["name", "percent"],
        properties: {
          name: { type: "string", enum: TERPENE_NAMES },
          percent: { type: ["number", "null"], description: "Percent of product weight. Convert mg/g by dividing by 10." },
        },
      },
    },
  },
} as const;

const PROMPT =
  "This is a cannabis product's lab report (certificate of analysis) or package label. " +
  "Read the product's strain name, brand, test date, batch or lot number, and terpene results. " +
  "Map each terpene to the closest allowed name (e.g. beta-Myrcene -> Myrcene, trans-Caryophyllene -> Beta-Caryophyllene, " +
  "alpha-Humulene -> Humulene, 1,8-Cineole -> Eucalyptol, d-Limonene -> Limonene, 3-Carene -> Delta-3-Carene). " +
  "Skip terpenes that are ND, below LOQ, or not on the allowed list. Use null for anything the document does not show.";

type AiInput = { kind: "pdf"; data: Buffer } | { kind: "image"; data: Buffer; mediaType: "image/jpeg" | "image/png" | "image/webp" } | { kind: "text"; data: string };

async function readWithAi(input: AiInput): Promise<Omit<ScanResult, "sourceUrl" | "coaUrl" | "method" | "note"> | null> {
  const client = new Anthropic();
  const doc: Anthropic.ContentBlockParam =
    input.kind === "pdf"
      ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: input.data.toString("base64") } }
      : input.kind === "image"
        ? { type: "image", source: { type: "base64", media_type: input.mediaType, data: input.data.toString("base64") } }
        : { type: "text", text: input.data.slice(0, 60_000) };
  const response = await client.messages.create({
    // Set SCAN_AI_MODEL in Amplify to change it, e.g. claude-haiku-5-5 costs far less per scan.
    model: process.env.SCAN_AI_MODEL || "claude-opus-5-5",
    max_tokens: 4000,
    output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA as unknown as Record<string, unknown> } },
    messages: [{ role: "user", content: [doc, { type: "text", text: PROMPT }] }],
  });
  if (response.stop_reason === "refusal") return null;
  const text = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  try {
    const out = JSON.parse(text) as {
      strain: string | null; brand: string | null; tested_on: string | null; batch: string | null;
      terpenes: { name: string; percent: number | null }[];
    };
    const tested = out.tested_on && /^\d{4}-\d{2}-\d{2}$/.test(out.tested_on) ? out.tested_on : null;
    return {
      strain: out.strain?.trim().slice(0, 80) || null,
      brand: out.brand?.trim().slice(0, 80) || null,
      testedOn: tested,
      batch: out.batch?.trim().slice(0, 60) || null,
      terpenes: out.terpenes
        .filter((t) => TERPENE_NAMES.includes(t.name))
        .map((t) => ({ name: t.name, percent: typeof t.percent === "number" && t.percent > 0 && t.percent <= 30 ? t.percent : null }))
        .sort((a, b) => (b.percent ?? 0) - (a.percent ?? 0)),
    };
  } catch {
    return null;
  }
}

async function aiOrNull(input: AiInput) {
  if (!aiReady()) return null;
  try {
    return await readWithAi(input);
  } catch (e) {
    console.error("package scan AI read failed", e);
    return null;
  }
}

// ---------- entry points ----------

export async function readPackageLink(link: string): Promise<ScanResult> {
  const first = await safeFetch(link);
  let report: Fetched = first;
  // 1a4.com codes: no need to read the page, its numbers come straight from their own address.
  const retail = await readRetailId(first.url);
  if (retail?.length) {
    const found = readPairs(retail);
    if (found.terpenes.length || found.brand || found.strain) {
      return {
        sourceUrl: first.url, coaUrl: first.url, ...found, method: "text",
        note: found.terpenes.length
          ? "Read from the lab report. Double-check the numbers against the report."
          : "This package's report doesn't list any terpenes.",
      };
    }
  }
  // A web page often just links to the PDF: follow the most likely link.
  if (!isPdf(first) && first.contentType.includes("html")) {
    for (const href of pdfLinks(first.body.toString("utf8"), first.url)) {
      try {
        const f = await safeFetch(href);
        if (isPdf(f)) {
          report = f;
          break;
        }
      } catch {}
    }
  }
  const base = { sourceUrl: first.url, coaUrl: report.url };
  const imageType = /image\/(jpeg|png|webp)/.exec(report.contentType)?.[0] as "image/jpeg" | "image/png" | "image/webp" | undefined;

  let text = "";
  if (isPdf(report)) text = await pdfText(report.body).catch(() => "");
  else if (report.contentType.includes("html") || report.contentType.startsWith("text/")) text = htmlToText(report.body.toString("utf8"));

  const ai = await aiOrNull(
    isPdf(report) ? { kind: "pdf", data: report.body } : imageType ? { kind: "image", data: report.body, mediaType: imageType } : { kind: "text", data: text },
  );
  if (ai && (ai.terpenes.length || ai.strain || ai.brand)) return { ...base, ...ai, method: "ai", note: null };

  const page = readText(text);
  const raw = isPdf(report) ? "" : report.body.toString("utf8");
  let data: unknown[] = [];
  if (report.contentType.includes("json")) {
    try {
      data = [JSON.parse(raw)];
    } catch {}
  } else if (report.contentType.includes("html")) data = embeddedData(raw);
  const parsed = data.length ? merge(readPairs(pairsIn(data)), page) : page;
  if (parsed.terpenes.length) {
    return { ...base, ...parsed, method: "text", note: "Read from the lab report. Double-check the numbers against the report." };
  }
  return {
    ...base, ...parsed, terpenes: [], method: "link",
    note: aiReady()
      ? "We saved the lab report link, but couldn't read terpenes from it."
      : "We saved the lab report link. Its terpenes couldn't be read automatically yet, so add them from the report.",
  };
}

export async function readLabelPhoto(data: Buffer, mediaType: "image/jpeg" | "image/png" | "image/webp"): Promise<ScanResult | null> {
  const ai = await aiOrNull({ kind: "image", data, mediaType });
  if (!ai) return null;
  return { sourceUrl: null, coaUrl: null, ...ai, method: "ai", note: null };
}
