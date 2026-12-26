import type { ReactNode } from "react";
import Link from "next/link";
import FluffyCloud from "./FluffyCloud";
import "./cloud-sizes.css";

type Common = { children: ReactNode; label?: string; className?: string };
type Props = Common & ({ href: string } | { onClick: () => void; expanded?: boolean; pressed?: boolean; controls?: string });

/** A small fluffy cloud you can press (JT's "+≡", "+ New" and "Filter" clouds). A link with href, else a button. */
export default function CloudButton(props: Props) {
  const { children, label, className = "" } = props;
  const inside = (
    <>
      <FluffyCloud width={130} height={64} />
      <span className="cloud-button-words">{children}</span>
    </>
  );
  if ("href" in props) {
    return <Link href={props.href} className={`cloud-button ${className}`} aria-label={label}>{inside}</Link>;
  }
  return (
    <button
      type="button"
      className={`cloud-button ${className}`}
      aria-label={label}
      aria-expanded={props.expanded}
      aria-pressed={props.pressed}
      aria-controls={props.controls}
      onClick={props.onClick}
    >
      {inside}
    </button>
  );
}
