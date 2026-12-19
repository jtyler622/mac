import type { Metadata } from "next";
import { Suspense } from "react";
import SiteHeader from "@/components/SiteHeader";
import ContactForm from "./ContactForm";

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
  return <ContactForm initialReason={reason === "room_ban" ? "Banned from a Sesh Room" : ""} />;
}
