"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { LOOSE_DATE_EXAMPLES, parseLooseDate } from "@/lib/loose-date";

export type LogInput = {
  entryId: number | null;
  strainId: number;
  loggedOn: string;
  /** A loose date as typed ("March 2024", "summer '97"); loggedOn is then its rough date. */
  loggedWhen?: string | null;
  type: "indica" | "sativa" | "hybrid" | null;
  brand: string;
  dispensary: string;
  city: string;
  state: string;
  hearts: number | null;
  notes: string;
  terpeneIds: number[];
  /** Same order as terpeneIds; null when no percentage was given. */
  terpenePercents: (number | null)[];
  effectIds: number[];
  activityIds: number[];
  smells: string[];
  /** From a package scan: the lab report link, test date, batch and the terpenes it showed. */
  scan?: { coaUrl: string; testedOn: string | null; batch: string | null; terpenes: { terpeneId: number; percent: number | null }[] } | null;
};

const ids = (v: unknown, max = 5) =>
  Array.isArray(v) && v.length <= max && v.every((x) => Number.isInteger(x) && x > 0) ? (v as number[]) : null;
const short = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export async function saveLog(input: LogInput): Promise<{ error?: string }> {
  const terpeneIds = ids(input.terpeneIds, 6);
  const effectIds = ids(input.effectIds, 10);
  const activityIds = ids(input.activityIds);
  if (!Number.isInteger(input.strainId)) return { error: "Pick a strain." };
  if (!terpeneIds || !effectIds || !activityIds) return { error: "Pick up to 6 terpenes, 10 feelings and 5 activities." };
  const terpenePercents = terpeneIds.map((_, i) => {
    const v = Array.isArray(input.terpenePercents) ? input.terpenePercents[i] : null;
    return typeof v === "number" && v > 0 && v <= 100 ? Math.round(v * 100) / 100 : null;
  });
  const smells = Array.isArray(input.smells)
    ? input.smells.filter((x): x is string => typeof x === "string").map((x) => x.trim().slice(0, 30)).filter(Boolean).slice(0, 6)
    : [];
  if (input.hearts !== null && !(Number.isInteger(input.hearts) && input.hearts >= 1 && input.hearts <= 5)) {
    return { error: "Ratings are 1 to 5 hearts." };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.loggedOn)) return { error: "Pick a date." };
  // A loose date has to read back to the same rough date (tomorrow's date allowed for time zones).
  let loggedWhen: string | null = null;
  if (typeof input.loggedWhen === "string" && input.loggedWhen.trim()) {
    const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    const read = parseLooseDate(input.loggedWhen, tomorrow);
    if (!read || read.date !== input.loggedOn) return { error: `Try a date like ${LOOSE_DATE_EXAMPLES}.` };
    loggedWhen = read.label;
  }
  const type = input.type && ["indica", "sativa", "hybrid"].includes(input.type) ? input.type : null;
  const notes = short(input.notes, 2000);

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) return { error: "Please sign in again." };

  const { data: savedId, error } = await supabase.rpc("save_strain_log", {
    entry_id: input.entryId,
    strain: input.strainId,
    logged: input.loggedOn,
    strain_kind: type,
    brand_name: short(input.brand, 80),
    dispensary: short(input.dispensary, 80),
    city: short(input.city, 60),
    state_code: short(input.state, 30),
    heart_count: input.hearts,
    note: notes,
    terpene_ids: terpeneIds,
    effect_ids: effectIds,
    activity_ids: activityIds,
    smell_words: smells,
    terpene_percents: terpenePercents,
  });
  if (error) {
    if (error.message.includes("future")) return { error: "That date is in the future." };
    console.error("save_strain_log failed", error);
    // Show the database's reason too, so a setup problem (e.g. a missing SQL step) is easy to spot.
    return { error: `We couldn't save that entry. Please try again. (${error.message})` };
  }
  // Saved separately so older setups (before the loose-dates SQL) still save the entry.
  const { error: whenError } = await supabase.from("strain_logs").update({ logged_when: loggedWhen }).eq("id", Number(savedId));
  if (whenError && loggedWhen) {
    console.error("saving logged_when failed", whenError);
    return { error: `The entry saved, but not the date "${loggedWhen}". (${whenError.message})` };
  }
  const scan = input.scan;
  if (scan && typeof scan.coaUrl === "string" && /^https?:\/\//i.test(scan.coaUrl) && scan.coaUrl.length <= 500) {
    const { error: scanError } = await supabase.rpc("record_package_scan", {
      log: Number(savedId),
      coa: scan.coaUrl,
      tested: typeof scan.testedOn === "string" && /^\d{4}-\d{2}-\d{2}$/.test(scan.testedOn) ? scan.testedOn : null,
      lot: typeof scan.batch === "string" ? scan.batch.slice(0, 60) : null,
      terps: (Array.isArray(scan.terpenes) ? scan.terpenes : [])
        .filter((t) => Number.isInteger(t?.terpeneId))
        .slice(0, 12)
        .map((t) => ({ terpene_id: t.terpeneId, percent: typeof t.percent === "number" ? t.percent : null })),
    });
    // The entry itself is saved; a missing SQL step only loses the lab link, so don't block on it.
    if (scanError) console.error("record_package_scan failed", scanError);
  }
  const next = await afterSave(supabase, Number(savedId), auth.claims.sub, input.strainId, input.hearts);
  // New entries earn 1 Joint Point; the journal says so once.
  redirect(input.entryId === null ? `${next}${next.includes("?") ? "&" : "?"}posted=1` : next);
}

/**
 * "Which do you like more?": a rated log that has no place yet among the person's other logs
 * with the same hearts gets the pop-up on the journal. With nothing to compare to, it is simply placed.
 */
async function afterSave(
  supabase: Awaited<ReturnType<typeof createClient>>,
  logId: number,
  userId: string,
  strainId: number,
  hearts: number | null,
) {
  if (!hearts || !Number.isInteger(logId)) return "/journal";
  const { data: saved } = await supabase.from("strain_logs").select("rank_score").eq("id", logId).maybeSingle();
  if (!saved || saved.rank_score !== null) return "/journal";
  const { count } = await supabase
    .from("strain_logs")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("hearts", hearts)
    .neq("id", logId)
    .neq("strain_id", strainId)
    .not("rank_score", "is", null);
  if (!count) {
    await supabase.rpc("place_log_rank", { log: logId });
    return "/journal";
  }
  return `/journal?rank=${logId}`;
}

/** Saves the answer to "Which do you like more?": the log goes between above and below, or level with tiedWith. */
export async function placeRank(
  logId: number,
  place: { above: number | null; below: number | null; tiedWith: number | null },
): Promise<{ error?: string }> {
  const ok = (v: unknown) => v === null || Number.isInteger(v);
  if (!Number.isInteger(logId) || !ok(place.above) || !ok(place.below) || !ok(place.tiedWith)) return { error: "Entry not found." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("place_log_rank", {
    log: logId,
    above: place.above,
    below: place.below,
    tied_with: place.tiedWith,
  });
  if (error) return { error: "We couldn't save your pick. Please try again." };
  return {};
}

export async function deleteLog(entryId: number): Promise<{ error?: string }> {
  if (!Number.isInteger(entryId)) return { error: "Entry not found." };
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) return { error: "Please sign in again." };
  const { error } = await supabase.from("strain_logs").delete().eq("id", entryId).eq("user_id", auth.claims.sub);
  if (error) return { error: "We couldn't delete that entry. Please try again." };
  redirect("/journal");
}
