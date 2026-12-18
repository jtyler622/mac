import type { Metadata } from "next";
import Link from "next/link";
import LegalPage, { CONTACT_EMAIL } from "@/components/LegalPage";

export const metadata: Metadata = { title: "Terms of Service | Let's Sesh" };

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Service">
      <p>
        These terms are the agreement between you and Let&apos;s Sesh (&quot;we&quot;, &quot;us&quot;) for using
        connectandsesh.com. By using the site, you agree to them and to our <Link href="/privacy">Privacy Policy</Link>.
      </p>

      <h2>Who can use Let&apos;s Sesh</h2>
      <p>
        You must be 21 or older. You&apos;re responsible for following the cannabis laws where you live. You need to give
        true account details, keep your password private, and have only one account.
      </p>

      <h2>What Let&apos;s Sesh is, and isn&apos;t</h2>
      <p>
        Let&apos;s Sesh is a journal and social space for sharing cannabis experiences. We don&apos;t sell, buy, deliver or
        arrange the sale of cannabis or anything else containing it.
      </p>

      <h2>Not medical advice</h2>
      <p>
        Terpene, strain and effect information, suggestions and anything members post are for general information and
        personal journaling only. They aren&apos;t medical advice, and everyone&apos;s body reacts differently. Talk to a
        doctor about health questions. Never drive or operate machinery while impaired.
      </p>

      <h2>Your posts</h2>
      <p>
        You own what you post. You give us permission to store it, show it on the site to members and visitors as described
        in our Privacy Policy, and use it without your name in anonymous terpene statistics. You can delete your logs at any
        time.
      </p>

      <h2>Community rules</h2>
      <p>Don&apos;t:</p>
      <ul>
        <li>Offer to sell, buy, trade or give away cannabis, or arrange any of that.</li>
        <li>Harass, threaten, or post hateful or sexual content about anyone.</li>
        <li>Post anything that involves anyone under 21.</li>
        <li>Post other people&apos;s private information, or pretend to be someone else.</li>
        <li>Spam, use bots, scrape the site, or try to break or get around its security.</li>
        <li>Post anything illegal, or anything you don&apos;t have the right to share.</li>
      </ul>
      <p>We can remove content and suspend or close accounts that break these rules.</p>

      <h2>Joint Points</h2>
      <p>
        Joint Points are a fun way to show appreciation. They have no cash value, can&apos;t be bought, sold or exchanged for
        money, and can only be spent in Points Place. We can change how points work, and points may be removed if they were
        earned by breaking these terms.
      </p>

      <h2>The site as it is</h2>
      <p>
        We work hard to keep Let&apos;s Sesh running and accurate, but the site is provided &quot;as is&quot;, without
        guarantees. Strain, terpene, dispensary and lab data may be incomplete or out of date. To the extent the law allows,
        we aren&apos;t responsible for losses that come from using the site, and our total responsibility is limited to $100.
      </p>

      <h2>Ending your account</h2>
      <p>
        You can stop using Let&apos;s Sesh at any time and ask us to delete your account by emailing{" "}
        <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>

      <h2>Changes</h2>
      <p>
        We may update these terms. We&apos;ll change the date above and tell members about big changes. Using the site
        after that means you accept the new terms.
      </p>

      <h2>Contact</h2>
      <p>
        Questions? Email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>
    </LegalPage>
  );
}
