/** A 1 to 5 heart rating, shown as filled and empty hearts. */
export default function Hearts({ value }: { value: number | null }) {
  if (!value) return null;
  return (
    <span className="hearts" role="img" aria-label={`${value} of 5 hearts`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} aria-hidden="true" className={n <= value ? "on" : "off"}>
          {n <= value ? "♥" : "♡"}
        </span>
      ))}
    </span>
  );
}
