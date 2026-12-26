import { highLabel, highShort } from "@/lib/high";

/** "CoolGuy420 · Stoned": what someone picked today, next to their username (words only). */
export default function HighBadge({ level }: { level: number | null | undefined }) {
  const label = highLabel(level);
  const short = highShort(level);
  if (!label || !short) return null;
  return (
    <span className="high-badge" title={`So high, I'm: ${label}`}>
      <span className="sr-only">So high, I&apos;m: </span>
      {short === label ? label : <abbr title={label}>{short}</abbr>}
    </span>
  );
}
