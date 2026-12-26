import FluffyCloud from "./FluffyCloud";

/** A soft fluffy cloud that fills its parent (the parent needs position: relative). */
export default function CloudShape({ className = "" }: { className?: string }) {
  return <FluffyCloud className={`cloud-shape ${className}`} width={200} height={140} />;
}
