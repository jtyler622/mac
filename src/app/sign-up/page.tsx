import type { Metadata } from "next";
import GoogleButton from "@/components/GoogleButton";
import { Suspense } from "react";
import { cookies } from "next/headers";
import { BIRTHDAY_COOKIE, parseBirthday } from "@/lib/age";
import SignUpForm from "./SignUpForm";
import BrandCloud from "@/components/BrandCloud";

export const metadata: Metadata = { title: "Sign up | Let's Sesh" };

export default function SignUpPage() {
  return (
    <main className="gate">
      <div className="gate-card wide">
        <p className="brand"><BrandCloud /></p>
        <h1>Create your account</h1>
        <GoogleButton next={"/onboarding"} />
        <Suspense fallback={<p className="muted">Loading…</p>}>
          <SignUpWithBirthday />
        </Suspense>
      </div>
    </main>
  );
}

/** Fills in the birthday the visitor gave at the age check. */
async function SignUpWithBirthday() {
  const birthday = parseBirthday((await cookies()).get(BIRTHDAY_COOKIE)?.value);
  return <SignUpForm rememberedBirthday={birthday} />;
}
