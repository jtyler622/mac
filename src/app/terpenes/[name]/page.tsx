import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import PhotoCloud, { type PhotoCloudShape } from "@/components/PhotoCloud";
import { createClient } from "@/lib/supabase/server";
import { terpeneColor } from "@/lib/colors";
import { BODY_NOTE, type LibraryTerpene } from "@/lib/terpenes";
import { EVIDENCE_LABEL, RESEARCH_NOTE, TERPENE_RESEARCH } from "@/lib/terpene-research";
import AddToTryButton from "./AddToTryButton";

export const metadata: Metadata = { title: "Terpene | Let's Sesh" };

/** The cloud behind the description, from JT's sky photos: "mound" or "drift". */
const CLOUD: PhotoCloudShape = "mound";

export default function TerpenePage({ params }: PageProps<"/terpenes/[name]">) {
  return (
    <>
      <SiteHeader />
      <main className="page">
        <p className="small"><Link href="/terpenes">← Terpene Library</Link></p>
        <Suspense fallback={<p className="muted">Loading…</p>}>
          <Terpene params={params} />
        </Suspense>
      </main>
    </>
  );
}

type High = { strain_id: number; name: string; reports: number; share: number; logged: boolean; on_try_list: boolean };

async function Terpene({ params }: { params: PageProps<"/terpenes/[name]">["params"] }) {
  const { name } = await params;
  const wanted = decodeURIComponent(name).toLowerCase();
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const signedIn = Boolean(auth?.claims);

  const { data: lib } = await supabase.rpc("terpene_library");
  const t = ((lib ?? []) as LibraryTerpene[]).find((x) => x.name.toLowerCase() === wanted);
  if (!t) notFound();
  const { data: highRows } = await supabase.rpc("strains_high_in", { terpene: t.name, max_results: 10 });
  const high = (highRows ?? []) as High[];
  const c = terpeneColor(t.color);
  const research = TERPENE_RESEARCH[t.name] ?? [];

  return (
    <article className="terp-detail" style={{ "--terp": c } as React.CSSProperties}>
      <header className={`terp-hero ${CLOUD}`}>
        <PhotoCloud shape={CLOUD} id="terp-cloud" />
        <div className="terp-hero-body">
          <span className="dot big" style={{ background: c }} aria-hidden="true" />
          <h1>{t.name}</h1>
          {t.in_my_profile && <p className="terp-mine">In your Terpene Profile</p>}
          <p className="terp-about">{t.about}</p>
          <div className="sc-puffs">
            {t.smells.map((s) => <span key={s} className="sc-puff">👃 {s}</span>)}
          </div>
        </div>
      </header>

      <section className="terp-section">
        <h2>Known for</h2>
        <div className="sc-puffs left">
          {t.known_for.map((k) => <span key={k} className="sc-terp" style={{ background: `color-mix(in srgb, ${c} 22%, white)`, borderColor: c }}>{k}</span>)}
        </div>
        {t.found_in.length > 0 && <p className="small">Also found in nature: <strong>{t.found_in.join(", ")}</strong></p>}
      </section>

      <section className="terp-section" aria-labelledby="terp-research">
        <h2 id="terp-research">What researchers are studying</h2>
        {research.length === 0 ? (
          <p className="muted">We don&apos;t have research to share on {t.name} yet. Your own journal is a good place to start.</p>
        ) : (
          <>
            <ul className="terp-research">
              {research.map((r) => (
                <li key={r.claim}>
                  <span className={`terp-evidence ${r.level}`}>{EVIDENCE_LABEL[r.level]}</span>
                  <span>
                    {r.claim}
                    {r.source && (
                      <>
                        {" "}
                        <a href={r.source.url} target="_blank" rel="noopener noreferrer" className="small">
                          {r.source.label}<span className="sr-only"> (opens in a new tab)</span>
                        </a>
                      </>
                    )}
                  </span>
                </li>
              ))}
            </ul>
            <p className="muted small">{RESEARCH_NOTE}</p>
          </>
        )}
      </section>

      <section className="terp-section terp-you">
        <h2>What it does for you</h2>
        {!signedIn ? (
          <p className="muted">
            <Link href={`/sign-up?next=/terpenes/${encodeURIComponent(t.name)}`}>Make a free account</Link> to log strains and see what {t.name} does for you.
          </p>
        ) : t.my_logs > 0 ? (
          <p>
            {t.name} is in <strong>{t.my_logs}</strong> of your journal entries
            {t.my_avg_hearts ? <>, which you rated <strong>{Number(t.my_avg_hearts)}♥</strong> on average</> : null}.
            {t.my_feelings.length > 0 && <> With it, you most often felt <strong>{t.my_feelings.join(", ")}</strong>.</>}
          </p>
        ) : (
          <p className="muted">You haven&apos;t logged a strain with {t.name} yet. Try one below and see how it feels for you.</p>
        )}
        <p className="muted small">{BODY_NOTE}</p>
      </section>

      <section className="terp-section">
        <h2>Strains high in {t.name}</h2>
        {high.length === 0 ? (
          <p className="muted">Not enough reports yet. Every log adds to this.</p>
        ) : (
          <ul className="recent-row wrap">
            {high.map((s) => (
              <li key={s.strain_id} className="recent-cloud">
                <span>{s.name}</span>
                <small>top terpene in {Math.round(Number(s.share) * 100)}% of {s.reports > 1 ? "reports" : "report"}</small>
                {!signedIn ? null : s.logged ? (
                  <small className="muted">✓ in your journal</small>
                ) : (
                  <AddToTryButton strainId={s.strain_id} added={s.on_try_list} />
                )}
              </li>
            ))}
          </ul>
        )}
        <p className="muted small">From journal entries and lab tests (lab data: Cannlytics, CC BY 4.0).</p>
      </section>
    </article>
  );
}
