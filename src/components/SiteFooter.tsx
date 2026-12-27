import Link from "next/link";

// Sits at the very bottom of every page, on desktop and phone.
export default function SiteFooter() {
  return (
    <footer className="site-footer">
      <nav aria-label="Legal">
        <Link href="/privacy">Privacy Policy</Link> · <Link href="/termsofservice">Terms of Service</Link> ·{" "}
        <Link href="/disclaimer">Disclaimer</Link>
      </nav>
      <p>For adults 21+. Let&apos;s Sesh doesn&apos;t sell cannabis.</p>
    </footer>
  );
}
