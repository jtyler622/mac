"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import JointIcon from "@/components/JointIcon";
import { pickBuddy as saveBuddy } from "@/components/buddy/settings";
import { createClient } from "@/lib/supabase/client";

export type ShopItem = {
  id: number;
  kind: "avatar" | "buddy" | "cloud" | "border" | "sesh_border" | "other";
  name: string;
  blurb: string;
  image_path: string | null;
  price: number;
  available: boolean;
  phase: string | null;
  style?: string | null;
  buddy_id?: number | null;
};

const SECTIONS: { kind: ShopItem["kind"]; title: string; empty: string }[] = [
  { kind: "avatar", title: "Avatars", empty: "New avatars are on the way." },
  { kind: "buddy", title: "Buddies", empty: "Buddies are being drawn. They'll show up here soon." },
  { kind: "sesh_border", title: "Sesh Room borders", empty: "" },
  { kind: "cloud", title: "Cloud types", empty: "" },
  { kind: "border", title: "Borders", empty: "" },
];

export default function PointsShop({
  balance,
  items,
  owned,
  merchUrl,
  usingBorder = null,
  usingBuddy = null,
}: {
  balance: { earned: number; spent: number; balance: number };
  items: ShopItem[];
  owned: number[];
  merchUrl: string;
  usingBorder?: number | null;
  usingBuddy?: number | null;
}) {
  const router = useRouter();
  const [note, setNote] = useState<{ id: number; text: string } | null>(null);
  // The item waiting on "Yes, swap": spending points can't be undone.
  const [asking, setAsking] = useState<number | null>(null);
  const [pending, start] = useTransition();

  // Sesh Room borders: pick which one frames your video box (or none).
  function pickBorder(id: number | null) {
    setNote(null);
    start(async () => {
      const { data, error } = await createClient().rpc("set_sesh_border", { item: id });
      if (error || data !== "ok") setNote({ id: id ?? -1, text: "Couldn't change your border. Try again." });
      router.refresh();
    });
  }

  // Buddies: pick who is on your page. None picked means Dougy.
  function pickBuddy(item: ShopItem | null) {
    setNote(null);
    start(async () => {
      const ok = await saveBuddy(item?.buddy_id ?? null, item?.name ?? null);
      if (!ok) return setNote({ id: item?.id ?? -2, text: "Couldn't change your buddy. Try again." });
      router.refresh();
    });
  }

  function buy(item: ShopItem) {
    setAsking(null);
    setNote(null);
    start(async () => {
      const { data, error } = await createClient().rpc("buy_shop_item", { item: item.id });
      const text =
        error ? "Couldn't buy that. Try again."
        : data === "bought" ? (item.kind === "sesh_border" ? `${item.name} is yours! Tap "Use it" to put it on your video box.` : item.kind === "buddy" ? `${item.name} is yours! Tap "Use ${item.name}" to bring them to your page.` : `${item.name} is yours! Use it from ⚙️ Settings.`)
        : data === "short" ? `You need ${item.price - balance.balance} more Joint Points.`
        : data === "owned" ? "You already have this."
        : "This isn't available yet.";
      setNote({ id: item.id, text });
      router.refresh();
    });
  }

  return (
    <>
      <div className="pp-top">
        <section className="pp-balance" aria-label="Your Joint Points">
          <JointIcon big />
          <div>
            <p className="pp-balance-count">{balance.earned.toLocaleString()}</p>
            <p className="pp-balance-label">{balance.earned === 1 ? "joint point" : "joint points"} earned</p>
          </div>
        </section>
        <a href="#buy-points" className="pp-buy-link">Buy more joint points</a>
      </div>

      <section id="buy-points" className="pp-section pp-buy" aria-label="Buy Joint Points">
        <h2>Buy Joint Points</h2>
        <p className="muted small">
          Earn Joint Points by logging strains, checking in once a day on your journal, getting them on your logs, posts and live sesh comments, catching ducks in Live Sesh, and inviting friends with your personal link. Buying points with a card is coming soon.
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
            {sec.kind === "sesh_border" ? (
              <p className="muted small pp-border-note">
                A thin frame around your video box in Sesh Rooms. No border is the default.{" "}
                {usingBorder !== null ? (
                  <button type="button" className="link-button" disabled={pending} onClick={() => pickBorder(null)}>Go back to no border</button>
                ) : null}
              </p>
            ) : null}
            {sec.kind === "buddy" && list.length > 0 ? (
              <p className="muted small pp-border-note">
                The little one who hangs out on your page. Dougy is free for everyone.{" "}
                {usingBuddy !== null ? (
                  <button type="button" className="link-button" disabled={pending} onClick={() => pickBuddy(null)}>Go back to Dougy</button>
                ) : null}
                {note?.id === -2 && <span role="status"> {note.text}</span>}
              </p>
            ) : null}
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
                        <span className={`pp-swatch pp-${i.kind}`} data-border={i.kind === "sesh_border" ? i.style ?? undefined : undefined} aria-hidden="true" />
                      )}
                      <strong>{i.name}</strong>
                      {i.blurb && <small className="muted">{i.blurb}</small>}
                      <span className="pp-price"><JointIcon /> {i.price}<span className="sr-only"> Joint Points</span></span>
                      {mine && i.kind === "sesh_border" ? (
                        usingBorder === i.id ? (
                          <span className="chip cloud-chip selected" aria-current="true">Using it ✓</span>
                        ) : (
                          <button type="button" className="chip cloud-chip" disabled={pending} onClick={() => pickBorder(i.id)}>Use it</button>
                        )
                      ) : mine && i.kind === "buddy" ? (
                        usingBuddy !== null && usingBuddy === i.buddy_id ? (
                          <span className="chip cloud-chip selected" aria-current="true">On your page ✓</span>
                        ) : (
                          <button type="button" className="chip cloud-chip" disabled={pending} onClick={() => pickBuddy(i)}>Use {i.name}</button>
                        )
                      ) : mine ? (
                        <Link href="/profile/edit" className="chip cloud-chip selected">Owned · use it</Link>
                      ) : i.available && asking === i.id ? (
                        <div className="pp-ask" role="group" aria-label={`Swap ${i.price} Joint Points for ${i.name}?`}>
                          <span>Swap {i.price} points?</span>
                          <button type="button" className="chip cloud-chip selected" autoFocus disabled={pending} onClick={() => buy(i)}>Yes, swap</button>
                          <button type="button" className="chip cloud-chip" onClick={() => setAsking(null)}>Not now</button>
                        </div>
                      ) : i.available ? (
                        <button type="button" className="chip cloud-chip" disabled={pending || !afford} onClick={() => { setNote(null); setAsking(i.id); }}>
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
