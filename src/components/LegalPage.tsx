import type { ReactNode } from "react";
import Link from "next/link";

export const LEGAL_UPDATED = "December 17, 2026";
export const CONTACT_EMAIL = "admin@connectandsesh.com";

// Shared frame for the Privacy Policy and Terms pages. These pages skip the age gate
// so Google (and anyone else) can read them before entering the site.
export default function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="page legal">
      <p className="brand"><Link href="/">Let&apos;s Sesh</Link></p>
      <h1>{title}</h1>
      <p className="muted small">Last updated {LEGAL_UPDATED}</p>
      {children}
      <p className="legal-nav small">
        <Link href="/privacy">Privacy Policy</Link> · <Link href="/terms">Terms of Service</Link> ·{" "}
        <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
      </p>
    </main>
  );
}

export function LegalLinks() {
  return (
    <p className="legal-links small">
      <Link href="/privacy">Privacy Policy</Link> · <Link href="/terms">Terms of Service</Link>
    </p>
  );
}
