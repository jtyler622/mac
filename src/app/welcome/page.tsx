import type { Metadata } from "next";
import { Suspense } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { BIRTHDAY_COOKIE, parseBirthday } from "@/lib/age";
import { createClient } from "@/lib/supabase/server";
import WelcomeForm from "./WelcomeForm";
import BrandCloud from "@/components/BrandCloud";

export const metadata: Metadata = { title: "Finish signing up | Let's Sesh" };

export default function WelcomePage({ searchParams }: PageProps<"/welcome">) {
  return (
    <main className="gate">
      <div className="gate-card wide">
        <p className="brand"><BrandCloud /></p>
        <h1>Almost there!</h1>
        <p className="muted">Pick a username and confirm your birthday to finish your account.</p>
        <Suspense fallback={<p className="muted">Loading…</p>}>
          <Welcome searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

async function Welcome({ searchParams }: { searchParams: PageProps<"/welcome">["searchParams"] }) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect("/sign-in");
  const meta = (auth.claims.user_metadata ?? {}) as Record<string, unknown>;
  if (meta.birthday) redirect("/onboarding");
  const name = String(meta.full_name ?? meta.name ?? "").slice(0, 60);
  const email = String(auth.claims.email ?? "");
  // Suggest a username from the email, e.g. "jane.doe+x@gmail.com" -> "jane.doe".
  const suggested = email.split("@")[0].split("+")[0].replace(/[^A-Za-z0-9_.]/g, "").slice(0, 24);
  const next = (await searchParams).next;
  return (
    <WelcomeForm
      name={name}
      username={suggested.length >= 3 ? suggested : ""}
      email={email}
      next={typeof next === "string" ? next : "/onboarding"}
      rememberedBirthday={parseBirthday((await cookies()).get(BIRTHDAY_COOKIE)?.value)}
    />
  );
}
