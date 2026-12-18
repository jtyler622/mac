import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { HOME_PATH } from "@/lib/home";
import { createClient } from "@/lib/supabase/server";
import { supabaseConfigured } from "@/lib/supabase/config";
import { LegalLinks } from "@/components/LegalPage";

export default function Home() {
  return (
    <main className="gate">
      <div className="gate-card">
        <p className="brand">Let&apos;s Sesh</p>
        <h1>Your strain journal, your Terpene Profile, your people.</h1>
        <p className="muted">
          Track the strains you try, learn which terpenes work for you, and see what your
          friends are loving.
        </p>
        {supabaseConfigured ? (
          <Suspense fallback={null}>
            <AccountActions />
          </Suspense>
        ) : (
          <p className="muted">Coming soon.</p>
        )}
        <LegalLinks />
      </div>
    </main>
  );
}

async function AccountActions() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) {
    return (
      <div className="actions">
        <Link className="button-primary" href="/feed">Take a look around</Link>
        <Link className="button-ghost" href="/sign-up">Create an account</Link>
        <Link className="button-ghost" href="/sign-in">Sign in</Link>
      </div>
    );
  }
  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name, onboarded_at")
    .eq("id", data.claims.sub)
    .single();
  // Signed-in people go straight into the site.
  if (profile?.onboarded_at) redirect(HOME_PATH);
  return (
    <div className="actions">
      <p>Welcome{profile?.display_name ? `, ${profile.display_name}` : ""}!</p>
      <Link className="button-primary" href="/onboarding">Finish your Terpene Profile</Link>
      <form action="/auth/sign-out" method="post">
        <button type="submit" className="button-ghost">Sign out</button>
      </form>
    </div>
  );
}
