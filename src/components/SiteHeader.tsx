import Link from "next/link";
import SiteNav from "./SiteNav";

/** Top bar on every inside page. Visitors see a shorter menu that invites them to sign up. */
export default function SiteHeader() {
  return (
    <header className="site-header">
      <Link href="/feed" className="brand">Let&apos;s Sesh</Link>
      <SiteNav />
    </header>
  );
}
