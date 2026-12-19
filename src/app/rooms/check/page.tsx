import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import { createClient } from "@/lib/supabase/server";
import { checkSetup } from "@/lib/livekit";

export const metadata: Metadata = { title: "Check video setup | Sesh Rooms" };

/** Admins only: shows whether the LiveKit settings in Amplify fit together. Never shows the secret. */
export default function CheckPage() {
  return (
    <>
      <SiteHeader />
      <main className="page">
        <div className="card narrow">
          <h1>Check video setup</h1>
          <Suspense fallback={<p className="muted">Checking…</p>}>
            <Check />
          </Suspense>
        </div>
      </main>
    </>
  );
}

async function Check() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect("/sign-in?next=/rooms/check");
  const { data: staff } = await supabase.rpc("is_staff");
  if (!staff) return <p className="muted">Only Let&apos;s Sesh admins can see this page.</p>;
  const r = await checkSetup();
  const row = (ok: boolean, label: string, detail: string) => (
    <li style={{ display: "grid", gap: 2 }}>
      <strong>{ok ? "✅" : "❌"} {label}</strong>
      <span className="muted small">{detail}</span>
    </li>
  );
  return (
    <>
      <ul style={{ listStyle: "none", display: "grid", gap: 12 }}>
        {row(r.urlSet && r.urlLooksRight, "LIVEKIT_URL",
          !r.urlSet ? "Missing." : r.urlLooksRight ? `Points at ${r.urlHost}. Make sure this is the same project the key is from.` : `Should look like wss://your-project.livekit.cloud. Right now it's for "${r.urlHost || "not a web address"}".`)}
        {row(r.keySet && r.keyStart.startsWith("API"), "LIVEKIT_API_KEY",
          !r.keySet ? "Missing." : `Starts with "${r.keyStart}", ${r.keyLength} characters.${r.keyStart.startsWith("API") ? "" : " LiveKit keys start with API. Is this the secret by mistake?"}`)}
        {row(r.secretSet && r.secretLength >= 40, "LIVEKIT_API_SECRET",
          !r.secretSet ? "Missing." : `${r.secretLength} characters (usually about 43).${r.secretLength < 40 ? " Looks cut off, or it's the key by mistake." : ""}`)}
        {row(!r.hadSpacesOrQuotes, "No extra spaces or quotes", r.hadSpacesOrQuotes ? "One value had spaces or quotes around it. The site now strips them, but it's worth fixing in Amplify." : "Clean.")}
        {row(r.serverAccepted, "LiveKit accepts the key and secret",
          r.serverAccepted ? "Yes! Video should work. If a room still says invalid token, redeploy main and try again." : r.serverError ? `No: ${r.serverError}. The key and secret don't match each other, or they're from a different project than the URL. Make a new key in that project and paste both.` : "Not tried (something above is missing).")}
      </ul>
    </>
  );
}
