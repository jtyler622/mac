import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import { createClient } from "@/lib/supabase/server";
import LogForm from "../LogForm";
import { loadLogOptions } from "../options";

export const metadata: Metadata = { title: "Log a strain | Let's Sesh" };

export default function NewLogPage({ searchParams }: PageProps<"/journal/new">) {
  return (
    <>
      <SiteHeader />
      <main className="page">
        <div className="card log-card">
          <h1>Log a strain</h1>
          <Suspense fallback={<p className="muted">Loading…</p>}>
            <NewLog searchParams={searchParams} />
          </Suspense>
        </div>
      </main>
    </>
  );
}

async function NewLog({ searchParams }: { searchParams: PageProps<"/journal/new">["searchParams"] }) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect("/sign-in?next=/journal/new");
  const { strain: strainParam } = await searchParams;
  const strainId = Number(Array.isArray(strainParam) ? strainParam[0] : strainParam);
  const [options, strain] = await Promise.all([
    loadLogOptions(supabase),
    Number.isInteger(strainId) && strainId > 0
      ? supabase.from("strains").select("id, name").eq("id", strainId).maybeSingle().then((r) => r.data)
      : Promise.resolve(null),
  ]);
  return (
    <LogForm
      options={options}
      initial={{
        entryId: null,
        strain,
        loggedOn: "",
        loggedWhen: null,
        type: null,
        brand: "",
        dispensary: "",
        city: "",
        state: "",
        hearts: null,
        notes: "",
        terpeneIds: [],
        terpenePercents: [],
        effectIds: [],
        activityIds: [],
        smells: [],
      }}
    />
  );
}
