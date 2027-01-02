import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import { CONTACT_EMAIL } from "@/components/LegalPage";
import { createClient } from "@/lib/supabase/server";
import ContactForm from "./ContactForm";
import "@/app/rooms/rooms.css"; // the form's look is shared with Start a Sesh

export const metadata: Metadata = { title: "Contact Us | Let's Sesh" };

export default function ContactPage({ searchParams }: PageProps<"/contact">) {
  return (
    <>
      <SiteHeader />
      <main className="page">
        <div className="card narrow">
          <h1>Contact Us</h1>
          <Suspense fallback={null}>
            <Form searchParams={searchParams} />
          </Suspense>
        </div>
      </main>
    </>
  );
}

async function Form({ searchParams }: { searchParams: PageProps<"/contact">["searchParams"] }) {
  const { reason } = await searchParams;
  const { data } = await (await createClient()).auth.getClaims();
  // Anyone who can't sign in still needs a way to reach us.
  if (!data?.claims) {
    return (
      <p>
        Email us at <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. Have an account?{" "}
        <Link href="/sign-in?next=/contact">Sign in</Link> to send a message from here.
      </p>
    );
  }
  return <ContactForm initialReason={reason === "room_ban" ? "Banned from a Sesh Room" : ""} />;
}
