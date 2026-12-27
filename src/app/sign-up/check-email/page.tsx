import type { Metadata } from "next";
import Link from "next/link";
import BrandCloud from "@/components/BrandCloud";

export const metadata: Metadata = { title: "Check your email | Let's Sesh" };

export default function CheckEmailPage() {
  return (
    <main className="gate">
      <div className="gate-card">
        <p className="brand"><BrandCloud /></p>
        <h1>Check your email</h1>
        <p className="muted">
          We sent you a link to confirm your email. Open it on this device to finish setting up
          your Terpene Profile.
        </p>
        <p className="muted small">
          Didn&apos;t get it? Check your spam folder, or <Link href="/sign-up">try again</Link>.
        </p>
      </div>
    </main>
  );
}
