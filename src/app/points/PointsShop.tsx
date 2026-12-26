"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export type ShopItem = {
  id: number;
  kind: "avatar" | "buddy" | "cloud" | "border" | "other";
  name: string;
  blurb: string;
  image_path: string | null;
  price: number;
  available: boolean;
  phase: string | null;
};

const SECTIONS: { kind: ShopItem["kind"]; title: string; empty: string }[] = [
  { kind: "avatar", title: "Avatars", empty: "New avatars are on the way." },
  { kind: "buddy", title: "Buddies", empty: "Buddies are being drawn. They'll show up here soon." },
  { kind: "cloud", title: "Cloud types", empty: "" },
  { kind: "border", title: "Borders", empty: "" },
];

export default function PointsShop({
  balance,
  items,
  owned,
  merchUrl,
}: {
  balance: { earned: number; spent: number; balance: number };
  items: ShopItem[];
  owned: number[];
  merchUrl: string;
}) {
  const router = useRouter();
  const [note, setNote] = useState<{ id: number; text: string } | null>(null);
  const [pending, start] = useTransition();

  function buy(item: ShopItem) {
    setNote(null);
    start(async () => {
      const { data, error } = await createClient().rpc("buy_shop_item", { item: item.id });
      const text =
        error ? "Couldn't buy that. Try again."
        : data === "bought" ? `${item.name} is yours! Use it from ⚙️ Settings.`
        : data === "short" ? `You need ${item.price - balance.balance} more Joint Points.`
        : data === "owned" ? "You already have this."
        : "This isn't available yet.";
      setNote({ id: item.id, text });
      router.refresh();
    });
  }

  return (
    <>
      <section className="pp-balance" aria-label="Your Joint Points">
        <span className="jp-icon big" aria-hidden="true">👍</span>
        <div>
          <p className="pp-balance-count">{balance.balance.toLocaleString()}</p>
          <p className="pp-balance-label">Joint Points to spend</p>
          <p className="muted small">{balance.earned.toLocaleString()} earned · {balance.spent.toLocaleString()} spent</p>
        </div>
      </section>

      <section className="pp-section pp-buy" aria-label="Buy thumbs up points">
        <h2>Buy thumbs up points</h2>
        <p className="muted small">
          Earn Joint Points by logging strains, getting 👍 on your logs and posts, and catching ducks in Live Sesh. Buying points with a card is coming soon.
        </p>
        <span className="button-ghost pp-merch-soon" aria-disabled="true">💳 Coming soon</span>
      </section>

      {SECTIONS.map((sec) => {
        const list = items.filter((i) => i.kind === sec.kind);
        if (list.length === 0 && !sec.empty) return null;
        const phase = list.length > 0 && list.every((i) => !i.available) ? list[0].phase : null;
        return (
          <section key={sec.kind} className="pp-section">
            <h2>
              {sec.title} {phase && <span className="pp-phase">{phase} · coming soon</span>}
            </h2>
            {list.length === 0 ? (
              <p className="muted small">{sec.empty}</p>
            ) : (
              <div className="pp-grid">
                {list.map((i) => {
                  const mine = owned.includes(i.id);
                  const afford = balance.balance >= i.price;
                  return (
                    <article key={i.id} className={`pp-item ${mine ? "owned" : ""} ${i.available ? "" : "soon"}`}>
                      {i.image_path ? (
                        // eslint-disable-next-line @next/next/no-img-element -- small local SVGs
                        <img src={i.image_path} alt="" width={84} height={84} />
                      ) : (
                        <span className={`pp-swatch pp-${i.kind}`} aria-hidden="true" />
                      )}
                      <strong>{i.name}</strong>
                      {i.blurb && <small className="muted">{i.blurb}</small>}
                      <span className="pp-price">👍 {i.price}</span>
                      {mine ? (
                        <Link href={i.kind === "avatar" ? "/profile/edit" : "/onboarding"} className="chip cloud-chip selected">Owned · use it</Link>
                      ) : i.available ? (
                        <button type="button" className="chip cloud-chip" disabled={pending || !afford} onClick={() => buy(i)}>
                          {afford ? "Swap points" : `Need ${i.price - balance.balance} more`}
                        </button>
                      ) : (
                        <span className="chip cloud-chip ghost">Coming soon</span>
                      )}
                      {note?.id === i.id && <small className="pp-note" role="status">{note.text}</small>}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        );
      })}

      <section className="pp-section pp-merch">
        <h2>Let&apos;s Sesh merch</h2>
        <p className="muted small">Real-world gear, sold off-site. Paid with money, not Joint Points.</p>
        {merchUrl ? (
          <a href={merchUrl} target="_blank" rel="noopener noreferrer" className="button-primary">Shop merch ↗</a>
        ) : (
          <span className="button-ghost pp-merch-soon" aria-disabled="true">Merch coming soon</span>
        )}
      </section>
    </>
  );
}
