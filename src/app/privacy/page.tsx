import type { Metadata } from "next";
import LegalPage, { CONTACT_EMAIL } from "@/components/LegalPage";

export const metadata: Metadata = { title: "Privacy Policy | Let's Sesh" };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy">
      <p>
        Let&apos;s Sesh (&quot;we&quot;, &quot;us&quot;) runs connectandsesh.com, a strain journal and social space for adults
        21 and over. We don&apos;t sell cannabis, and we don&apos;t sell your personal information. This policy explains
        what we collect, why, and the choices you have.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li><strong>Account details:</strong> your name, username, email address, birthday (to confirm you&apos;re 21+) and
          password. Passwords are stored only in scrambled (hashed) form, so no one, including us, can read them.</li>
        <li><strong>Google sign-in:</strong> if you choose &quot;Continue with Google&quot;, Google shares your name, email
          address and profile picture link with us. We don&apos;t get your Google password or access to anything else in your
          Google account.</li>
        <li><strong>What you add:</strong> strain logs, ratings, notes, terpenes, feelings, smells, activities, favorites,
          your To Try list, profile picks, avatar, friends, Joint Points and anything else you post.</li>
        <li><strong>Quick logs:</strong> when you tap Smoked, Smoking or Edible, we keep which one and the time, so we know when
          to ask how you feel. Only you can see that.</li>
        <li><strong>Notifications:</strong> if you turn them on, we keep the address your browser gives us for sending them to
          that device. We delete it when you turn them off or sign out there. They never name a strain.</li>
        <li><strong>Invite links:</strong> if you make a personal invite link, anyone who opens it sees the name you put on it.
          We also keep a record of who joined with whose link.</li>
        <li><strong>Package scans:</strong> if you scan a package QR code or label photo, we read the linked lab report or
          photo to fill in your log. We keep the lab report link and the test details on your log, not the photo.</li>
        <li><strong>Sesh Helper chat:</strong> most answers are ones we wrote ourselves, and your question never leaves our
          servers. If we don&apos;t have an answer and AI is switched on, your messages are sent to Anthropic, whose AI writes
          one, along with a short summary of the terpenes, ratings and feelings in your journal. We
          don&apos;t send your name, username or email. We don&apos;t save the chat on our servers, only how many questions
          AI answered for you each day. It stays in your browser tab until you clear it, sign out or close the tab. Anthropic may keep
          messages for a limited time under its own policies.</li>
        <li><strong>Team accounts:</strong> accounts with a &ldquo;Let&apos;s Sesh team&rdquo; tag are run by us to start conversations.</li>
        <li><strong>Online status:</strong> when you&apos;re signed in, we note when you were last active so your friends can
          see who&apos;s online.</li>
        <li><strong>Location:</strong> if you allow it, your browser&apos;s location is used on your device to sort and suggest
          nearby dispensaries. We don&apos;t store it.</li>
        <li><strong>Cookies:</strong> we use cookies to remember that you passed the 21+ check, to keep you signed in and to remember
          display choices like how many clouds you like per row.
          We don&apos;t use advertising or tracking cookies.</li>
      </ul>

      <h2>How we use it</h2>
      <ul>
        <li>To run your account and show your journal, profile and Terpene Profile.</li>
        <li>To suggest strains, friends and posts that match your terpenes. Strain suggestions also use your feelings,
          ratings and how you like to consume. Other members only ever see totals, like &ldquo;loved by 3 members who consume like you&rdquo;.</li>
        <li>To build anonymous terpene statistics per strain, brand and shop, which help everyone&apos;s suggestions.</li>
        <li>To keep the site safe, stop spam and bots, and enforce our Terms.</li>
        <li>To send account emails, like confirming your email or resetting your password.</li>
      </ul>

      <h2>Who can see your information</h2>
      <p>
        Your username, avatar, profile and strain logs can be seen by other members, and posts in the Feed can be seen by
        visitors who have confirmed they&apos;re 21+. Your email address and birthday are never shown to anyone.
      </p>

      <h2>Services we use</h2>
      <p>We share information only with the companies that help us run the site, and only for that purpose:</p>
      <ul>
        <li>Supabase (database, sign-in and storage)</li>
        <li>Amazon Web Services (hosting)</li>
        <li>Google (optional sign-in)</li>
        <li>Cloudflare Turnstile (robot check)</li>
        <li>Resend (account emails)</li>
        <li>Your browser&apos;s notification service, run by Google, Apple, Mozilla or Microsoft (only if you turn notifications on;
          the message itself is encrypted on the way to your device)</li>
        <li>Anthropic (reading package labels and lab reports when you scan and answering your questions in the Sesh Helper chat)</li>
      </ul>
      <p>We may also share information if the law requires it, or to protect the safety of our members.</p>

      <h2>Your choices</h2>
      <ul>
        <li>You can change your profile, picks and logs at any time, and delete your logs.</li>
        <li>You can ask us for a copy of your information, or to delete your account and everything in it, by emailing{" "}
          <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.</li>
        <li>If you signed in with Google, you can also remove our access in your Google Account settings.</li>
      </ul>

      <h2>Keeping it safe</h2>
      <p>
        Data is sent over encrypted connections, and our database only lets each member change their own information. No
        system is perfect, so please use a password you don&apos;t use anywhere else.
      </p>

      <h2>Adults only</h2>
      <p>
        Let&apos;s Sesh is only for people 21 and over. We don&apos;t knowingly collect information from anyone younger, and
        we delete it if we learn we have.
      </p>

      <h2>Changes</h2>
      <p>
        If we change this policy, we&apos;ll update the date above, and we&apos;ll tell members about big changes before they
        take effect.
      </p>

      <h2>Contact</h2>
      <p>
        Questions? Email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>
    </LegalPage>
  );
}
