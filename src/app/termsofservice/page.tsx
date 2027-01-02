import type { Metadata } from "next";
import Link from "next/link";
import LegalPage, { CONTACT_EMAIL } from "@/components/LegalPage";

export const metadata: Metadata = { title: "Terms of Service | Let's Sesh" };

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Service" updated="December 26, 2026">
      <p>
        These terms are the agreement between you and Let&apos;s Sesh (&quot;we&quot;, &quot;us&quot;) for using
        connectandsesh.com. By using the site, you agree to them and to our <Link href="/privacy">Privacy Policy</Link>.
      </p>

      <h2>Who can use Let&apos;s Sesh</h2>
      <p>
        You must be 21 or older. You&apos;re responsible for following the cannabis laws where you live. You need to give
        true account details, keep your password private, and have only one account.
      </p>

      <h2>No sales, no underage use</h2>
      <p>
        Let&apos;s Sesh is a journal and social space for sharing cannabis experiences. We don&apos;t sell, buy, deliver or
        arrange the sale of cannabis or anything that contains it, and we don&apos;t condone the illegal sale or use of
        cannabis, any sale or sharing with anyone under 21, or the abuse of cannabis.
      </p>
      <ul>
        <li>Only buy cannabis from licensed dispensaries where it&apos;s legal for you.</li>
        <li>Never sell, give or share cannabis with anyone under 21.</li>
        <li>Don&apos;t take cannabis across state lines or into places where it&apos;s illegal.</li>
        <li>Keep cannabis away from children and pets.</li>
      </ul>

      <h2>Use responsibly</h2>
      <p>
        Let&apos;s Sesh is for adults who choose to use cannabis legally, in private, without harming themselves or others.
      </p>
      <ul>
        <li>Never drive or operate machinery while impaired.</li>
        <li>Start low and go slow, and don&apos;t use cannabis while pregnant or breastfeeding.</li>
        <li>Don&apos;t use cannabis in public places where it&apos;s not allowed.</li>
        <li>
          If cannabis use is causing problems for you or someone you know, free and confidential help is available 24/7 from
          the SAMHSA National Helpline at <a href="tel:18006624357">1-800-662-4357</a>.
        </li>
      </ul>

      <h2>Not medical advice</h2>
      <p>
        Terpene, strain and effect information, suggestions and anything members post are for general information and
        personal journaling only. They aren&apos;t medical advice, and cannabis isn&apos;t presented here as a treatment or
        cure for anything. Everyone&apos;s body reacts differently, so talk to a doctor about health questions.
        Our <Link href="/disclaimer">Terpene &amp; Strain Disclaimer</Link> has more and is part of these terms.
        The Sesh Helper chatbot is automated, may use AI and can be wrong, so double-check anything important.
      </p>

      <h2>Your posts</h2>
      <p>
        You own what you post. You give us permission to store it, show it on the site to members and visitors as described
        in our <Link href="/privacy">Privacy Policy</Link>, and use it without your name in anonymous terpene statistics. You
        can delete your logs at any time.
      </p>

      <h2>Community rules</h2>
      <p>
        You can share your own legal, adult, private cannabis experiences. To keep the space safe, don&apos;t post or do any
        of the following:
      </p>
      <ul>
        <li>Offer to sell, buy, trade or give away cannabis, or arrange any of that, including deals, prices or giveaways.</li>
        <li>Show or encourage illegal activity, including using cannabis where it&apos;s against the law.</li>
        <li>Show, involve or appeal to anyone under 21.</li>
        <li>Show or encourage overconsumption, being incapacitated, driving while impaired, or anything that could hurt you
          or someone else.</li>
        <li>Show or encourage the use of other illegal drugs, or the misuse of prescription drugs or other substances.</li>
        <li>Post paid promotions or sponsored content for a cannabis business without our written OK.</li>
        <li>Harass, threaten, or post hateful or sexual content about anyone.</li>
        <li>Post other people&apos;s private information, or pretend to be someone else.</li>
        <li>Spam, use bots, scrape the site, or try to break or get around its security.</li>
        <li>Post anything else that&apos;s illegal, or that you don&apos;t have the right to share.</li>
      </ul>
      <p>We can remove content and suspend or close accounts that break these rules.</p>

      <h2>Joint Points</h2>
      <p>
        Joint Points are a fun way to show appreciation. You earn one for each strain you log (deleting a log takes its point back), one for each day you check in on your journal, whether or not you had any, and one each time someone gives your log, post or live sesh comment a Joint Point. You also earn them for each friend who makes their own account with your personal invite link (making extra accounts yourself doesn&apos;t count). They have no cash value, can&apos;t be bought, sold or exchanged for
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
