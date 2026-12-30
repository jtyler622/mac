import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import { createClient } from "@/lib/supabase/server";
import LogForm, { type LogFormInitial } from "../../LogForm";
import { loadLogOptions } from "../../options";

export const metadata: Metadata = { title: "Edit entry | Let's Sesh" };

export default function EditLogPage({ params }: PageProps<"/journal/[id]/edit">) {
  return (
    <>
      <SiteHeader />
      <main className="page">
        <div className="card log-card">
          <h1>Edit entry</h1>
          <Suspense fallback={<p className="muted">Loading…</p>}>
            <EditLog params={params} />
          </Suspense>
        </div>
      </main>
    </>
  );
}

type Row = {
  id: number;
  logged_on: string;
  logged_when?: string | null;
  type: LogFormInitial["type"];
  brand: string | null;
  dispensary_name: string | null;
  dispensary_city: string | null;
  dispensary_state: string | null;
  hearts: number | null;
  hearts_auto?: boolean;
  notes: string | null;
  smells: string[] | null;
  strains: { id: number; name: string } | null;
  log_tags: { kind: string; terpene_id: number | null; percent: number | null; effect_id: number | null; activity_id: number | null }[];
};

async function EditLog({ params }: { params: PageProps<"/journal/[id]/edit">["params"] }) {
  const { id } = await params;
  const entryId = Number(id);
  if (!Number.isInteger(entryId)) notFound();

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect(`/sign-in?next=/journal/${entryId}/edit`);

  const [options, { data }] = await Promise.all([
    loadLogOptions(supabase),
    supabase
      .from("strain_logs")
      .select(
        "*, " +
          "strains (id, name), log_tags (id, kind, terpene_id, percent, effect_id, activity_id)",
      )
      .eq("id", entryId)
      .eq("user_id", auth.claims.sub)
      .order("id", { referencedTable: "log_tags" })
      .maybeSingle(),
  ]);
  const row = data as unknown as Row | null;
  if (!row) notFound();

  const tagIds = (kind: string, key: "terpene_id" | "effect_id" | "activity_id") =>
    row.log_tags.filter((t) => t.kind === kind && t[key] !== null).map((t) => t[key] as number);

  return (
    <LogForm
      options={options}
      initial={{
        entryId: row.id,
        strain: row.strains,
        loggedOn: row.logged_on,
        loggedWhen: row.logged_when ?? null,
        type: row.type,
        brand: row.brand ?? "",
        dispensary: row.dispensary_name ?? "",
        city: row.dispensary_city ?? "",
        state: row.dispensary_state ?? "",
        hearts: row.hearts,
        heartsAuto: row.hearts_auto,
        notes: row.notes ?? "",
        terpeneIds: tagIds("terpene", "terpene_id"),
        terpenePercents: row.log_tags.filter((t) => t.kind === "terpene" && t.terpene_id !== null).map((t) => (t.percent === null ? null : Number(t.percent))),
        effectIds: tagIds("effect", "effect_id"),
        activityIds: tagIds("activity", "activity_id"),
        smells: row.smells ?? [],
      }}
    />
  );
}
