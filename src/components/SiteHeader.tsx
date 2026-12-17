import Link from "next/link";

/** Top bar for signed-in pages. */
export default function SiteHeader() {
  return (
    <header className="site-header">
      <Link href="/profile" className="brand">Let&apos;s Sesh</Link>
      <nav>
        <Link href="/journal">Journal</Link>
        <Link href="/try">To Try</Link>
        <Link href="/profile">Profile</Link>
        <form action="/auth/sign-out" method="post">
          <button type="submit" className="link-button">Sign out</button>
        </form>
      </nav>
    </header>
  );
}
