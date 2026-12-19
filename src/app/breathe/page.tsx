import type { Metadata } from "next";
import SiteHeader from "@/components/SiteHeader";
import Breathe from "./Breathe";

export const metadata: Metadata = { title: "Breathe | Let's Sesh" };

/** A calm-down page for when someone feels anxious or too high. Linked from the Sesh Room vibes. */
export default function BreathePage() {
  return (
    <>
      <SiteHeader />
      <main className="page">
        <Breathe />
      </main>
    </>
  );
}
