import type { Metadata } from "next";
import BrandCloud from "@/components/BrandCloud";

export const metadata: Metadata = {
  title: "Come back later | Let's Sesh",
};

export default function SorryPage() {
  return (
    <main className="gate">
      <div className="gate-card">
        <p className="brand"><BrandCloud /></p>
        <h1>Come back when you&apos;re 21</h1>
        <p className="muted">Let&apos;s Sesh is only for adults 21 and older.</p>
      </div>
    </main>
  );
}
