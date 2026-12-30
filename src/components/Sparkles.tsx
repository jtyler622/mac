import "./sparkles.css";

/** A burst of pixel sparkles at (x, y) inside its box. Purple for ducks and Dougy's Joint Points, green for extra room time. */
export default function Sparkles({ x, y, drift = 0, color = "purple" }: {
  x: number | string;
  y: number | string;
  drift?: number;
  color?: "purple" | "green";
}) {
  const src = color === "green" ? "/rooms/sparkle-green.svg" : "/rooms/sparkle.svg";
  return (
    <span className="sr-sparkles" style={{ left: x, top: y, "--drift": `${drift}px` } as React.CSSProperties} aria-hidden="true">
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={i} src={src} alt="" className={`sr-sparkle s${i}`} />
      ))}
    </span>
  );
}
