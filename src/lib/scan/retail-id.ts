import type { Pair } from "./embedded";
import { safeFetch } from "./safeFetch";

/**
 * Metrc "Retail ID" codes (1a4.com) are on packages in many states, New York included. The page they open
 * is an empty shell that asks this address for the product, brand and lab numbers, so we ask it too.
 */
type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});
const str = (...vs: unknown[]) => (vs.find((v) => typeof v === "string" && v.trim()) as string | undefined)?.trim() ?? null;
const num = (v: unknown) => {
  const n = typeof v === "string" && v.trim() ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};

export function retailIdDataUrl(link: string): string | null {
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return null;
  }
  if (url.hostname !== "app.1a4.com") return null;
  const m = /^\/(?:landingpage|coa_results)\/([^/]+)(?:\/(\d{1,6}))?\/?$/.exec(url.pathname);
  if (!m) return null;
  return `https://app.1a4.com/api/landingpage/data?id=${encodeURIComponent(decodeURIComponent(m[1]))}&index=${m[2] ?? 0}`;
}

/** "aPinene" -> "alpha-Pinene", "cisNerolidol" -> "cis-Nerolidol", "ocimeneIsomer1" -> "ocimene". */
const terpeneName = (key: string) =>
  key
    .replace(/Isomer\d*$/i, "")
    .replace(/^a([A-Z])/, "alpha-$1")
    .replace(/^b([A-Z])/, "beta-$1")
    .replace(/^g([A-Z])/, "gamma-$1")
    .replace(/_/g, "-")
    .replace(/([a-z])([A-Z])/g, "$1-$2");

/** Results are named like '["terpene","bMyrcene"]'. */
function resultName(raw: unknown): string | null {
  try {
    const parts: unknown = JSON.parse(String(raw));
    return Array.isArray(parts) ? str(parts[1]) : null;
  } catch {
    return null;
  }
}

/** Turns that answer into the "label, value" pairs the report reader understands. */
export function retailIdPairs(data: unknown): Pair[] {
  const d = obj(data);
  const product = obj(d.productCard);
  let coa = obj(obj(d.coaCard).data);
  const text = obj(d.coaCard).data;
  if (typeof text === "string") {
    try {
      coa = obj(JSON.parse(text));
    } catch {}
  }
  const out: Pair[] = [];
  const add = (label: string, value: string | null) => value && out.push({ label, value });
  add("product name", str(product.productName, product.name, product.title, coa.productName, coa.name, d.stagedProductName));
  add("brand", str(obj(d.brandCard).displayName, product.brandName) ?? str(obj(coa.manufacturer).name, d.stagedProducerName));
  add("batch", str(coa.batch));
  add("tested date", str(obj(coa.lab).at, coa.dateTested, coa.testedDate, obj(Array.isArray(coa.labTests) ? coa.labTests[0] : null).at));
  for (const group of [coa.ingredients, coa.terpenes]) {
    for (const [key, value] of Object.entries(obj(group))) {
      const v = obj(value);
      const weight = obj(v.weight);
      const mgPerG = num(weight.weightMgG) ?? num(v.weightMgG);
      const percent = num(v.percent) ?? num(weight.percent) ?? (mgPerG === null ? null : mgPerG / 10);
      if (percent !== null && !/^total|^other/i.test(key)) out.push({ label: terpeneName(key), value: `${percent}%` });
    }
  }
  // Newer reports list each result with its own unit instead.
  for (const row of Array.isArray(coa.analyteResults) ? coa.analyteResults.map(obj) : []) {
    for (const m of Array.isArray(row.measurements) ? row.measurements.map(obj) : [row]) {
      const key = resultName(obj(m.provenance).analyteKey) ?? str(m.analyteKey, row.analyteKey, row.label, row.name);
      const value = num(m.value) ?? num(m.result);
      const unit = str(m.unit, row.unit) ?? "";
      if (!key || value === null || /total/i.test(key) || String(m.qualifier ?? "").includes("<")) continue;
      if (unit === "%" || m.measurementBasis === "percent") out.push({ label: terpeneName(key), value: `${value}%` });
      else if (/^mg\/g$/i.test(unit)) out.push({ label: terpeneName(key), value: `${value / 10}%` });
    }
  }
  return out;
}

/** The product, brand and lab numbers behind a Retail ID page, or null when this isn't one. */
export async function readRetailId(link: string): Promise<Pair[] | null> {
  const address = retailIdDataUrl(link);
  if (!address) return null;
  try {
    const answer = await safeFetch(address);
    return retailIdPairs(JSON.parse(answer.body.toString("utf8")));
  } catch (e) {
    console.error("Retail ID data didn't load", e);
    return null;
  }
}
