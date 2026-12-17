import Link from "next/link";
import FriendsPopup from "./FriendsPopup";

/** Top bar for signed-in pages, plus the friends popup in the corner. */
export default function SiteHeader() {
  return (
    <header className="site-header">
      <Link href="/profile" className="brand">Let&apos;s Sesh</Link>
      <nav>
        <Link href="/feed">Feed</Link>
        <Link href="/journal">Journal</Link>
        <Link href="/terpenes">Terpenes</Link>
        <Link href="/try">To Try</Link>
        <Link href="/friends">Friends</Link>
        <Link href="/points">Points Place</Link>
        <Link href="/profile">Profile</Link>
        <form action="/auth/sign-out" method="post">
          <button type="submit" className="link-button">Sign out</button>
        </form>
      </nav>
      <FriendsPopup />
    </header>
  );
}
