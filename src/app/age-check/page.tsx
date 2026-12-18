import type { Metadata } from "next";
import AgeForm from "./AgeForm";
import { LegalLinks } from "@/components/LegalPage";

export const metadata: Metadata = {
  title: "Are you 21 or older? | Let's Sesh",
};

export default function AgeCheckPage() {
  return (
    <main className="gate">
      <div className="gate-card">
        <p className="brand">Let&apos;s Sesh</p>
        <h1>Are you 21 or older?</h1>
        <p className="muted">
          Let&apos;s Sesh is a strain journal and social space for adults 21 and over.
          We don&apos;t sell cannabis.
        </p>
        <AgeForm />
        <LegalLinks />
      </div>
    </main>
  );
}
