import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import { createClient } from "@/lib/supabase/server";
import LogForm from "../LogForm";
import QuickLog from "../QuickLog";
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
  const { strain: strainParam, full } = await searchParams;
  const strainId = Number(Array.isArray(strainParam) ? strainParam[0] : strainParam);
  const strain = Number.isInteger(strainId) && strainId > 0
    ? (await supabase.from("strains").select("id, name").eq("id", strainId).maybeSingle()).data
    : null;
  // Just the name and one tap (JT, 2026-12-29). ?full=1 is the whole form.
  if (full !== "1") return <QuickLog initial={strain} />;
  const options = await loadLogOptions(supabase);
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
