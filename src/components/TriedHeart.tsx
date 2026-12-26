/**
 * The viewer's heart on a strain (JT's sketch legend): empty = haven't tried it,
 * filled = tried it, glowing = one of your favorites.
 */
export default function TriedHeart({ tried, favorite }: { tried: boolean; favorite: boolean }) {
  const state = favorite ? "favorite" : tried ? "tried" : "untried";
  const label = favorite ? "One of your favorites" : tried ? "You've tried this" : "You haven't tried this";
  return (
    <span className={`tried-heart ${state}`} role="img" aria-label={label} title={label}>
      {tried || favorite ? "♥" : "♡"}
    </span>
  );
}
