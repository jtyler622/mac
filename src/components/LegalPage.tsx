import type { ReactNode } from "react";
import Link from "next/link";
import BrandCloud from "./BrandCloud";

export const LEGAL_UPDATED = "December 17, 2026";
export const CONTACT_EMAIL = "admin@connectandsesh.com";

// Shared frame for the Privacy Policy, Terms and Disclaimer pages. These pages skip the age gate
// so Google (and anyone else) can read them before entering the site.
export default function LegalPage({ title, updated = LEGAL_UPDATED, children }: { title: string; updated?: string; children: ReactNode }) {
  return (
    <main className="page legal">
      <p className="brand"><Link href="/"><BrandCloud /></Link></p>
      <h1>{title}</h1>
      <p className="muted small">Last updated {updated}</p>
      {children}
      <p className="legal-nav small">
        Contact: <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
      </p>
    </main>
  );
}
