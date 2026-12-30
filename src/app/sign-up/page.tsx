import type { Metadata } from "next";
import GoogleButton from "@/components/GoogleButton";
import { Suspense } from "react";
import { cookies } from "next/headers";
import { BIRTHDAY_COOKIE, parseBirthday } from "@/lib/age";
import InviteGate from "@/components/InviteGate";
import { checkInvite, savedInvite } from "@/lib/invite";
import { inviteLine } from "@/lib/invite-line";
import SignUpForm from "./SignUpForm";
import BrandCloud from "@/components/BrandCloud";

export const metadata: Metadata = { title: "Sign up | Let's Sesh" };

export default function SignUpPage() {
  return (
    <main className="gate">
      <div className="gate-card wide">
        <p className="brand"><BrandCloud /></p>
        <h1>Create your account</h1>
        <Suspense fallback={<p className="muted">Loading…</p>}>
          <SignUpWithBirthday />
        </Suspense>
      </div>
    </main>
  );
}

/** New accounts need a friend's invite. Also fills in the birthday the visitor gave at the age check. */
async function SignUpWithBirthday() {
  const birthday = parseBirthday((await cookies()).get(BIRTHDAY_COOKIE)?.value);
  const { needed, inviter } = await checkInvite(await savedInvite());
  if (needed && !inviter) return <InviteGate from="sign-up" />;
  return (
    <>
      {inviter ? <p className="invited-by">💌 {inviteLine(inviter)}</p> : null}
      <GoogleButton next={"/onboarding"} />
      <SignUpForm rememberedBirthday={birthday} />
    </>
  );
}
