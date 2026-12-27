import type { Metadata } from "next";
import { Suspense } from "react";
import SiteHeader from "@/components/SiteHeader";
import { createClient } from "@/lib/supabase/server";
import { BODY_NOTE, type LibraryTerpene } from "@/lib/terpenes";
import TerpeneLibrary from "./TerpeneLibrary";

export const metadata: Metadata = { title: "Terpene Library | Let's Sesh" };

export default function TerpenesPage() {
  return (
    <>
      <SiteHeader />
      <main className="page">
        <div className="page-title">
          <div>
            <h1>Terpene Library</h1>
            <p className="muted">Terpenes are the aroma compounds that give each strain its smell, and a big part of how it feels. Learn what each one is known for, and what it does for you.</p>
          </div>
        </div>
        {/* JT's intro copy (2026-12-18). */}
        <section className="terp-intro" aria-label="Everyone reacts differently">
          <p>
            Every individual has a unique chemical makeup. Some people think cilantro tastes like soap, some people have
            allergies- everyone is wired differently.
          </p>
          <p>
            That&apos;s also essentially why people react differently to certain strains. Certain Terpenes can make some
            people anxious while giving others the creative lock-in they crave.
          </p>
          <p>Feel free to use this list as a basic guideline when logging your strains to better understand how cannabis affects you.</p>
        </section>
        <Suspense fallback={<p className="muted">Loading terpenes…</p>}>
          <Library />
        </Suspense>
        <p className="muted small body-note">{BODY_NOTE}</p>
      </main>
    </>
  );
}

async function Library() {
  const supabase = await createClient();
  const [{ data }, { data: effects }] = await Promise.all([
    supabase.rpc("terpene_library"),
    supabase.from("effects").select("name").order("id"),
  ]);
  const terps = ((data ?? []) as LibraryTerpene[]).sort(
    (a, b) => Number(b.in_my_profile) - Number(a.in_my_profile) || b.reports - a.reports,
  );
  return <TerpeneLibrary terpenes={terps} feelings={(effects ?? []).map((e) => e.name)} />;
}
