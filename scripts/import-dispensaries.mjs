// Downloads New York's official list of licensed cannabis shops (Office of Cannabis Management,
// "Current OCM Licenses" on data.ny.gov) and writes data/dispensaries.csv.
// Only open shops are kept (medical-only ones are marked "(Medical)"). Map points are the center of each ZIP code,
// which is close enough to list nearby shops first.
// Run: node scripts/import-dispensaries.mjs [saved-download.json]   then   npm run seed:generate
// (Pass a saved copy of the download when Node can't reach the site directly, e.g. behind a proxy.)
import { readFileSync, writeFileSync } from "node:fs";
import zipcodes from "zipcodes";

const URL = "https://data.ny.gov/resource/jskf-tt3q.json?$limit=50000";

const clean = (s) => (s ?? "").replace(/\s+/g, " ").trim();
const isBlank = (s) => ["", "na", "n/a", "none", "-"].includes(clean(s).toLowerCase());
const titleCity = (s) => clean(s).toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
// "BUZZY NY, LLC" -> "Buzzy NY": drop company suffixes and soften all-caps names.
const shopName = (s) => {
  let n = clean(s).replace(/[,.]?\s*\b(L\.?L\.?C|Inc|Corp|Corporation|Co|Ltd|LLP|PLLC)\b\.?$/i, "").replace(/[,\s]+$/, "");
  if (n === n.toUpperCase()) n = n.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()).replace(/\bNy\b/g, "NY");
  return n;
};
// Multi-state operators (Registered Organizations) are listed under their company name;
// people know them by the store brand.
const STORE_BRANDS = {
  "columbia care": "Cannabist",
  "curaleaf": "Curaleaf",
  "pharmacann": "Verilife",
  "fiorello": "Rise",
  "valley agriceuticals": "Sunnyside",
  "vireo health": "Vireo Health",
  "citiva": "Be.",
  "etain": "Etain",
};
const storeBrand = (entity) => {
  const e = clean(entity).toLowerCase();
  const key = Object.keys(STORE_BRANDS).find((k) => e.startsWith(k));
  return key ? STORE_BRANDS[key] : null;
};
const csv = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));

const rows = process.argv[2] ? JSON.parse(readFileSync(process.argv[2], "utf8")) : await (await fetch(URL)).json();
const seen = new Set();
const out = [];
for (const r of rows) {
  const purpose = clean(r.business_purpose);
  // Registered Organizations (the big multi-state companies) show as "Non-Operational" in this
  // list even when their stores are open, so for them an active license is enough.
  const registered = clean(r.license_type).includes("Registered Organization");
  if (!purpose.includes("Retail Sales") && !(registered && purpose === "Medical Sales")) continue;
  if (registered ? r.license_status !== "Active" : r.operational_status !== "Active") continue;
  if (!r.address_line_1) continue;
  let name = shopName(isBlank(r.dba) ? (storeBrand(r.entity_name) ?? r.entity_name) : r.dba);
  if (purpose === "Medical Sales") name += " (Medical)";
  const key = `${r.license_number}|${r.location_id}`;
  if (seen.has(key)) continue;
  seen.add(key);
  const zip = clean(r.zip_code).slice(0, 5);
  const z = zipcodes.lookup(zip);
  out.push({
    source_id: `ny-ocm:${r.location_id}`,
    name,
    address: clean(r.address_line_1),
    city: titleCity(r.city),
    state: clean(r.state) || "NY",
    zip,
    lat: z?.latitude ?? "",
    lng: z?.longitude ?? "",
  });
}
out.sort((a, b) => a.name.localeCompare(b.name) || a.city.localeCompare(b.city));
const cols = ["source_id", "name", "address", "city", "state", "zip", "lat", "lng"];
writeFileSync("data/dispensaries.csv", [cols.join(","), ...out.map((o) => cols.map((c) => csv(o[c])).join(","))].join("\n") + "\n");
console.log(`Wrote data/dispensaries.csv: ${out.length} open New York shops (${out.filter((o) => o.lat === "").length} without a map point).`);
