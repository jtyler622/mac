import Link from "next/link";
import type { RecentStrain } from "@/lib/recent";

function short(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

/** A row of cloud bubbles for the last few strains someone tried. */
export default function RecentStrains({ items, own = true, title = "Recent Strains" }: { items: RecentStrain[]; own?: boolean; title?: string }) {
  return (
    <section className="recent-strains">
      <h2>{title}</h2>
      {items.length === 0 ? (
        <p className="muted small">{own ? "Strains you log will show up here." : "Nothing logged yet."}</p>
      ) : (
        <ul className="recent-row" tabIndex={own ? undefined : 0} aria-label={own ? undefined : title}>
          {items.map((r) => (
            <li key={r.strainId} className="recent-cloud">
              {own ? <Link href={`/journal/${r.logId}/edit`}>{r.name}</Link> : <span>{r.name}</span>}
              <small>
                {short(r.loggedOn)}
                {r.hearts ? ` · ${"♥".repeat(r.hearts)}` : ""}
              </small>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
