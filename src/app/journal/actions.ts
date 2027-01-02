"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { LOOSE_DATE_EXAMPLES, parseLooseDate } from "@/lib/loose-date";
import type { ScanResult } from "@/lib/scan/coa";
import { isLogMethod, MAX_FEELINGS, MAX_SMELLS, type LogMethod } from "@/lib/check-in";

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
  /** Hearts were tapped in this form, so they stop being an automatic rating even if the number is the same. */
  heartsByHand?: boolean;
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
const cleanSmells = (v: unknown) =>
  Array.isArray(v)
    ? v.filter((x): x is string => typeof x === "string").map((x) => x.trim().slice(0, 30)).filter(Boolean).slice(0, MAX_SMELLS)
    : [];
const goodHearts = (v: unknown) => v === null || (Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 5);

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
  const smells = cleanSmells(input.smells);
  if (!goodHearts(input.hearts)) return { error: "Ratings are 1 to 5 hearts." };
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
  if (input.heartsByHand === true && input.hearts !== null && input.entryId !== null) {
    // Fails harmlessly until the quick-log SQL has run.
    await supabase.from("strain_logs").update({ hearts_auto: false }).eq("id", Number(savedId));
  }
  if (input.scan) await recordScan(supabase, Number(savedId), input.scan);
  const next = await afterSave(supabase, Number(savedId), auth.claims.sub, input.strainId, input.hearts);
  // New entries earn 1 Joint Point; the journal says so once.
  redirect(input.entryId === null ? `${next}${next.includes("?") ? "&" : "?"}posted=1` : next);
}

type Db = Awaited<ReturnType<typeof createClient>>;
type ScannedTerpene = { terpeneId: number; percent: number | null };

/** Ties the lab report from a package scan to a saved entry. */
async function recordScan(supabase: Db, logId: number, scan: { coaUrl: string | null; testedOn: string | null; batch: string | null; terpenes: ScannedTerpene[] }) {
  if (typeof scan.coaUrl !== "string" || !/^https?:\/\//i.test(scan.coaUrl) || scan.coaUrl.length > 500) return;
  const { error } = await supabase.rpc("record_package_scan", {
    log: logId,
    coa: scan.coaUrl,
    tested: typeof scan.testedOn === "string" && /^\d{4}-\d{2}-\d{2}$/.test(scan.testedOn) ? scan.testedOn : null,
    lot: typeof scan.batch === "string" ? scan.batch.slice(0, 60) : null,
    terps: (Array.isArray(scan.terpenes) ? scan.terpenes : [])
      .filter((t) => Number.isInteger(t?.terpeneId))
      .slice(0, 12)
      .map((t) => ({ terpene_id: t.terpeneId, percent: typeof t.percent === "number" ? t.percent : null })),
  });
  // The entry itself is saved; a missing SQL step only loses the lab link, so don't block on it.
  if (error) console.error("record_package_scan failed", error);
}

/** The terpenes a scan named, as ours, strongest first. */
async function scannedTerpenes(supabase: Db, found: unknown): Promise<ScannedTerpene[]> {
  if (!Array.isArray(found) || !found.length) return [];
  const { data } = await supabase.from("terpenes").select("id, name");
  const ours = new Map(((data ?? []) as { id: number; name: string }[]).map((t) => [t.name.toLowerCase(), t.id]));
  const out: ScannedTerpene[] = [];
  for (const t of found.slice(0, 40)) {
    const terpeneId = ours.get(String(t?.name).toLowerCase());
    if (!terpeneId || out.some((o) => o.terpeneId === terpeneId)) continue;
    const p = t.percent;
    out.push({ terpeneId, percent: typeof p === "number" && p > 0 && p <= 100 ? Math.round(p * 100) / 100 : null });
  }
  return out;
}

/**
 * "Which do you like more?": a rated log that has no place yet among the person's other logs
 * with the same hearts gets the pop-up on the journal. With nothing to compare to, it is simply placed.
 * A log with no hearts is compared with everything instead, which gives it an automatic rating (JT, 2026-12-29).
 */
async function afterSave(
  supabase: Awaited<ReturnType<typeof createClient>>,
  logId: number,
  userId: string,
  strainId: number,
  hearts: number | null,
) {
  if (!Number.isInteger(logId)) return "/journal";
  if (!hearts) {
    // The hearts_auto column arrives with the quick-log SQL; before that, there's nothing to ask.
    const { data: others } = await supabase
      .from("strain_logs").select("id, hearts_auto").eq("user_id", userId).neq("id", logId).neq("strain_id", strainId).limit(1);
    return others?.length ? `/journal?rank=${logId}` : "/journal";
  }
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

/** The same for a log with no hearts: the picks give it an automatic rating, which comes back. */
export async function placeAuto(
  logId: number,
  place: { above: number | null; below: number | null; tiedWith: number | null },
): Promise<{ hearts: number } | { error: string }> {
  const ok = (v: unknown) => v === null || Number.isInteger(v);
  if (!Number.isInteger(logId) || !ok(place.above) || !ok(place.below) || !ok(place.tiedWith)) return { error: "Entry not found." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("place_log_auto", {
    log: logId,
    above: place.above,
    below: place.below,
    tied_with: place.tiedWith,
  });
  if (error) {
    console.error("place_log_auto failed", error);
    return { error: "We couldn't save your pick. Please try again." };
  }
  return { hearts: Number(data) };
}

/**
 * Quick log (JT, 2026-12-29): just the strain and how. The feelings come later, from the check-in.
 * Terpenes are filled in from what we know about the strain, the same as the full form does.
 */
export async function quickLog(input: {
  strainId: number;
  method: LogMethod;
  today: string;
  brand?: string | null;
  /** What a package scan found; its terpenes win over our own guess. */
  scan?: Pick<ScanResult, "coaUrl" | "testedOn" | "batch" | "terpenes"> | null;
}): Promise<{ error: string }> {
  if (!Number.isInteger(input.strainId)) return { error: "Pick a strain." };
  if (!isLogMethod(input.method) || !/^\d{4}-\d{2}-\d{2}$/.test(input.today)) return { error: "Something went wrong. Please try again." };
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) return { error: "Please sign in again." };

  const brand = short(input.brand, 80);
  const scanned = await scannedTerpenes(supabase, input.scan?.terpenes);
  const terps = scanned.slice(0, 6);
  if (!terps.length) {
    const { data: known } = await supabase.rpc("suggest_terpenes", { strain: input.strainId, brand_name: brand || null, shop_name: null });
    for (const t of ((known ?? []) as { terpene_id: number }[]).slice(0, 4)) terps.push({ terpeneId: t.terpene_id, percent: null });
  }
  const { data: savedId, error } = await supabase.rpc("save_strain_log", {
    entry_id: null,
    strain: input.strainId,
    logged: input.today,
    strain_kind: null,
    brand_name: brand,
    dispensary: "",
    city: "",
    state_code: "",
    heart_count: null,
    note: "",
    terpene_ids: terps.map((t) => t.terpeneId),
    effect_ids: [],
    activity_ids: [],
    smell_words: [],
    terpene_percents: terps.map((t) => t.percent),
  });
  if (error) {
    console.error("quick save_strain_log failed", error);
    return { error: `We couldn't save that entry. Please try again. (${error.message})` };
  }
  const id = Number(savedId);
  if (input.scan) await recordScan(supabase, id, { ...input.scan, terpenes: scanned });
  const { error: timerError } = await supabase.rpc("start_check_in", { log: id, how: input.method });
  // The entry is saved either way; without the timer, feelings can still be added from the journal.
  if (timerError) console.error("start_check_in failed", timerError);
  // Still smoking: smell and taste first. Already smoked: how they feel, right away (JT, 2027-01-02). Edibles need time.
  const next = { smoking: `/journal/${id}/smell`, smoked: `/journal/${id}/feel?posted=1`, edible: `/journal?posted=1&ask=${id}` };
  redirect(next[input.method]);
}

/** "Smell/taste?", asked while they're still smoking (JT, 2026-12-30). */
export async function saveSmells(logId: number, smells: string[]): Promise<{ error: string }> {
  if (!Number.isInteger(logId)) return { error: "Entry not found." };
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) return { error: "Please sign in again." };
  const { error } = await supabase.from("strain_logs").update({ smells: cleanSmells(smells) }).eq("id", logId).eq("user_id", auth.claims.sub);
  if (error) return { error: "We couldn't save that. Please try again." };
  redirect(`/journal?posted=1&ask=${logId}`);
}

/** Saves the "How do you feel?" answer, then on to the full form (`more`) or "Which do you like more?". */
export async function saveCheckIn(
  logId: number,
  input: {
    effectIds: number[]; hearts: number | null; smells: string[]; note: string; more: boolean;
    /** "How high are you?" and whether it shows next to their username; null when they didn't say. */
    high?: { level: number; share: boolean } | null;
    /** Straight after logging, so the journal still has to say "+1 Joint Point". */
    fresh?: boolean;
  },
): Promise<{ error: string }> {
  const effectIds = ids(input.effectIds, MAX_FEELINGS);
  if (!Number.isInteger(logId)) return { error: "Entry not found." };
  if (!effectIds) return { error: `Pick up to ${MAX_FEELINGS} feelings.` };
  if (!goodHearts(input.hearts)) return { error: "Ratings are 1 to 5 hearts." };
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) return { error: "Please sign in again." };
  const { error } = await supabase.rpc("save_check_in", {
    log: logId, effect_ids: effectIds, heart_count: input.hearts, note: short(input.note, 2000),
  });
  if (error) {
    console.error("save_check_in failed", error);
    return { error: `We couldn't save that. Please try again. (${error.message})` };
  }
  const { data: log } = await supabase
    .from("strain_logs").update({ smells: cleanSmells(input.smells) }).eq("id", logId).eq("user_id", auth.claims.sub)
    .select("strain_id, hearts").maybeSingle();
  const high = input.high;
  if (high && Number.isInteger(high.level) && high.level >= 1 && high.level <= 4) {
    // The same status as on the Feed. The feelings are saved either way.
    const { error: highError } = await supabase.rpc("set_my_high", { new_level: high.level, share: high.share === true });
    if (highError) console.error("set_my_high failed", highError);
  }
  if (input.more) redirect(`/journal/${logId}/edit`);
  const next = log ? await afterSave(supabase, logId, auth.claims.sub, log.strain_id, log.hearts) : "/journal";
  redirect(input.fresh === true ? `${next}${next.includes("?") ? "&" : "?"}posted=1` : next);
}

/** "Skip", straight after tapping Smoked: on to the journal, and no reminder later. */
export async function skipCheckIn(logId: number): Promise<{ error: string }> {
  if (!Number.isInteger(logId)) return { error: "Entry not found." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("finish_check_in", { log: logId });
  if (error) console.error("finish_check_in failed", error);
  redirect("/journal?posted=1");
}

/** "Not yet" on an edible: asks again in 30 minutes, for about 3 hours. */
export async function notYet(logId: number): Promise<{ again: boolean } | { error: string }> {
  if (!Number.isInteger(logId)) return { error: "Entry not found." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("snooze_check_in", { log: logId });
  if (error) return { error: "That didn't save. Please try again." };
  return { again: Boolean(data) };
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
