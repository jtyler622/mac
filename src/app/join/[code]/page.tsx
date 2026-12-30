import type { Metadata } from "next";
import { Suspense, cache } from "react";
import Link from "next/link";
import { checkInvite, readCode } from "@/lib/invite";
import { inviteLine } from "@/lib/invite-line";
import { SITE_DOMAIN } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";
import { acceptInvite } from "../actions";

// A personal invite: https://www.connectandsesh.com/join/CODE
// JT: nothing about cannabis here, in the link, or in the preview phones show for it. Just the name and the .com.

const invite = cache(async (code: string) => checkInvite(readCode(code)));

export async function generateMetadata({ params }: PageProps<"/join/[code]">): Promise<Metadata> {
  const { inviter } = await invite((await params).code);
  const title = inviter ? inviteLine(inviter) : "You're invited";
  const image = { url: `https://www.${SITE_DOMAIN}/invite-card.png`, width: 1200, height: 630, alt: "A smiling cloud" };
  return {
    title,
    description: SITE_DOMAIN,
    openGraph: { type: "website", siteName: SITE_DOMAIN, title, description: SITE_DOMAIN, images: [image] },
    twitter: { card: "summary_large_image", title, description: SITE_DOMAIN, images: [image] },
  };
}

export default function JoinPage({ params }: PageProps<"/join/[code]">) {
  return (
    <main className="gate join-page">
      <div className="gate-card">
        {/* eslint-disable-next-line @next/next/no-img-element -- small local SVG */}
        <img src="/icon-cloud.svg" alt="" width={96} height={96} className="join-cloud" />
        <Suspense fallback={<p className="muted">Opening your invite…</p>}>
          <Invite params={params} />
        </Suspense>
      </div>
    </main>
  );
}

async function Invite({ params }: { params: PageProps<"/join/[code]">["params"] }) {
  const { code } = await params;
  const [{ inviter, failed }, { data: auth }] = await Promise.all([invite(code), (await createClient()).auth.getClaims()]);

  if (auth?.claims?.user_metadata?.birthday) {
    return (
      <>
        <h1>You&apos;re already in!</h1>
        <p className="muted">You have an account, so there&apos;s nothing to do here. Invites are for new friends.</p>
        <Link href="/" className="button-primary">Go to the site</Link>
      </>
    );
  }
  if (!inviter) {
    return (
      <>
        <h1>{failed ? "That didn't load" : "We can't find this invite"}</h1>
        <p className="muted">
          {failed ? "Something went wrong on our side. Refresh the page to try again."
            : "The link may be missing a piece. Ask your friend to send it again."}
        </p>
      </>
    );
  }
  return (
    <>
      <h1>{inviteLine(inviter)}</h1>
      <p className="muted">There&apos;s a spot for you on {SITE_DOMAIN}. For adults 21 and older.</p>
      <form action={acceptInvite} className="actions">
        <input type="hidden" name="code" value={code} />
        <button type="submit" name="go" value="join" className="button-primary">Accept invite</button>
        <button type="submit" name="go" value="look" className="button-ghost">Look around first</button>
      </form>
    </>
  );
}
