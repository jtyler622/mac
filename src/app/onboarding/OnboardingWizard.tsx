"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { terpeneColor } from "@/lib/colors";
import { saveOnboarding } from "./actions";
import { activityLabel } from "@/lib/activities";
import { HOME_PATH } from "@/lib/home";
import BrandCloud from "@/components/BrandCloud";

type Terpene = { id: number; name: string; effect_words: string; smells: string[]; color: string | null; onboarding: boolean };
type Named = { id: number; name: string };
type Avatar = { id: number; name: string; image_path: string };
type Buddy = { id: number; name: string; blurb: string; image_path: string };

export type OnboardingData = {
  displayName: string;
  username: string;
  /** true when "Redo your picks" from Settings: also asks feelings and activities. */
  redo: boolean;
  terpenes: Terpene[];
  effects: Named[];
  activities: Named[];
  avatars: Avatar[];
  buddies: Buddy[];
  popularStrains: Named[];
  current: {
    terpeneIds: number[];
    effectIds: number[];
    activityIds: number[];
    strains: Named[];
    avatarId: number | null;
    buddyId: number | null;
  };
};

type Step = "strains" | "look" | "effects" | "activities" | "buddy" | "invite";

const MAX_TERPENES = 3;
const MAX_ACTIVITIES = 6;

function toggle(list: number[], id: number, max: number) {
  if (list.includes(id)) return list.filter((x) => x !== id);
  if (list.length >= max) return list;
  return [...list, id];
}

export default function OnboardingWizard({ data }: { data: OnboardingData }) {
  const router = useRouter();
  const steps = useMemo<Step[]>(() => {
    const s: Step[] = ["strains", "look"];
    if (data.redo) s.push("effects", "activities");
    if (data.buddies.length > 0) s.push("buddy");
    if (!data.redo) s.push("invite");
    return s;
  }, [data.redo, data.buddies.length]);

  const [step, setStep] = useState(0);
  const [strains, setStrains] = useState<Named[]>(data.current.strains);
  const [terpeneIds, setTerpeneIds] = useState<number[]>(data.current.terpeneIds);
  const [effectIds, setEffectIds] = useState<number[]>(data.current.effectIds);
  const [activityIds, setActivityIds] = useState<number[]>(data.current.activityIds);
  const [avatarId, setAvatarId] = useState<number | null>(data.current.avatarId ?? data.avatars[0]?.id ?? null);
  const [buddyId, setBuddyId] = useState<number | null>(data.current.buddyId);
  const [error, setError] = useState<string | null>(null);
  const [phase, setPhase] = useState<"steps" | "done" | "entering">("steps");
  const [saving, startSaving] = useTransition();

  const current = steps[step];
  const isLast = step === steps.length - 1;

  function finish() {
    setError(null);
    startSaving(async () => {
      const result = await saveOnboarding({
        terpeneIds,
        effectIds,
        activityIds,
        strainIds: strains.map((s) => s.id),
        avatarId,
        buddyId,
        keepOtherPicks: !data.redo,
      });
      if (result.error) {
        setError(result.error);
        return;
      }
      setPhase("done");
    });
  }

  function enter() {
    setPhase("entering");
    setTimeout(() => {
      router.push(data.redo ? "/profile" : HOME_PATH);
      router.refresh();
    }, 1800);
  }

  if (phase === "entering") {
    return (
      <div className="gate-card wide entering-cloud" role="status">
        <p className="brand big"><BrandCloud text="Let's Sesh!" /></p>
        <p className="entering-line">Creating your Terpene Profile…</p>
        <p className="muted small">Entering site</p>
      </div>
    );
  }

  if (phase === "done") {
    return (
      <div className="gate-card wide all-set">
        <h1>You&apos;re all set{data.displayName ? `, ${data.displayName}` : ""}!</h1>
        <p className="muted">
          Feel free to return to your Settings <span aria-hidden="true">⚙️</span> at any time to change your selections.
        </p>
        <button type="button" className="button-primary cloud-button" onClick={enter}>
          Let&apos;s Sesh!
        </button>
      </div>
    );
  }

  return (
    <div className="gate-card wide onboarding">
      <div className="onboarding-top">
        <ol className="steps" aria-label="Progress">
          {steps.map((s, i) => (
            <li key={s} className={i === step ? "active" : i < step ? "done" : ""} aria-current={i === step ? "step" : undefined} />
          ))}
        </ol>
      </div>

      {current === "strains" && <StrainStep popular={data.popularStrains} picked={strains} setPicked={setStrains} />}

      {current === "look" && (
        <>
          <AvatarStep avatars={data.avatars} avatarId={avatarId} setAvatarId={setAvatarId} />
          <TerpeneStep terpenes={data.terpenes} picked={terpeneIds} setPicked={setTerpeneIds} />
        </>
      )}

      {current === "effects" && (
        <section>
          <h1>How do you like to feel?</h1>
          <p className="muted">Pick up to 3 feelings you go for most.</p>
          <div className="chips">
            {data.effects.map((e) => (
              <button
                key={e.id}
                type="button"
                className={`chip cloud-chip ${effectIds.includes(e.id) ? "selected" : ""}`}
                aria-pressed={effectIds.includes(e.id)}
                onClick={() => setEffectIds((l) => toggle(l, e.id, 3))}
              >
                {e.name}
              </button>
            ))}
          </div>
          <p className="count">{effectIds.length} of 3 picked</p>
        </section>
      )}

      {current === "activities" && (
        <section>
          <h1>Select your favorite activities while you sesh</h1>
          <p className="muted">Pick up to {MAX_ACTIVITIES}. These help pair you with strains that fit what you enjoy.</p>
          <div className="chips">
            {data.activities.map((a) => (
              <button
                key={a.id}
                type="button"
                className={`chip cloud-chip ${activityIds.includes(a.id) ? "selected" : ""}`}
                aria-pressed={activityIds.includes(a.id)}
                onClick={() => setActivityIds((l) => toggle(l, a.id, MAX_ACTIVITIES))}
              >
                {activityLabel(a.name)}
              </button>
            ))}
          </div>
          <p className="count">{activityIds.length} of {MAX_ACTIVITIES} picked</p>
        </section>
      )}

      {current === "buddy" && <BuddyStep buddies={data.buddies} buddyId={buddyId} setBuddyId={setBuddyId} />}

      {current === "invite" && <InviteStep username={data.username} />}

      {error && <p className="form-error" role="alert">{error}</p>}

      <div className="wizard-nav">
        {step > 0 ? (
          <button type="button" className="button-ghost" onClick={() => setStep(step - 1)} disabled={saving}>
            Back
          </button>
        ) : (
          <span />
        )}
        <div className="wizard-nav-right">
          {!isLast && (
            <button type="button" className="button-ghost cloud-button" onClick={() => setStep(step + 1)}>
              Skip
            </button>
          )}
          <button
            type="button"
            className="button-primary"
            disabled={saving}
            onClick={() => (isLast ? finish() : setStep(step + 1))}
          >
            {isLast ? (saving ? "Saving…" : current === "invite" ? "Done" : "Save") : "Next"}
          </button>
        </div>
      </div>
    </div>
  );
}

function StrainStep({
  popular,
  picked,
  setPicked,
}: {
  popular: Named[];
  picked: Named[];
  setPicked: (fn: (l: Named[]) => Named[]) => void;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Named[]>([]);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    const timer = setTimeout(async () => {
      const { data } = await createClient().rpc("search_strains", { query: q, max_results: 8 });
      setResults((data as Named[] | null) ?? []);
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);

  const add = (s: Named) =>
    setPicked((l) => (l.some((x) => x.id === s.id) || l.length >= 3 ? l : [...l, s]));
  const remove = (id: number) => setPicked((l) => l.filter((x) => x.id !== id));
  const shown = query.trim().length >= 2 ? results : [];

  return (
    <section>
      <h1>Select your favorite strains</h1>
      <p className="muted">Up to 3 picks. Search, or tap what&apos;s popular right now.</p>
      {picked.length > 0 && (
        <div className="chips" aria-label="Your picks">
          {picked.map((s) => (
            <span key={s.id} className="chip cloud-chip selected">
              {s.name}
              <button type="button" className="chip-x" aria-label={`Remove ${s.name}`} onClick={() => remove(s.id)}>
                ×
              </button>
            </span>
          ))}
        </div>
      )}
      {popular.length > 0 && (
        <>
          <p className="label">Popular this week</p>
          <div className="chips">
            {popular.map((s) => {
              const on = picked.some((p) => p.id === s.id);
              return (
                <button
                  key={s.id}
                  type="button"
                  className={`chip cloud-chip ${on ? "selected" : ""}`}
                  aria-pressed={on}
                  disabled={!on && picked.length >= 3}
                  onClick={() => (on ? remove(s.id) : add(s))}
                >
                  {s.name}
                </button>
              );
            })}
          </div>
        </>
      )}
      <input
        className="search cloud-search"
        type="search"
        placeholder="Search strains"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label="Search strains"
      />
      {shown.length > 0 && (
        <ul className="results">
          {shown.map((s) => (
            <li key={s.id}>
              <button type="button" onClick={() => add(s)} disabled={picked.length >= 3}>
                {s.name}
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="count">{picked.length} of 3 picked</p>
    </section>
  );
}

function AvatarStep({
  avatars,
  avatarId,
  setAvatarId,
}: {
  avatars: Avatar[];
  avatarId: number | null;
  setAvatarId: (id: number) => void;
}) {
  if (avatars.length === 0) return null;
  const index = Math.max(0, avatars.findIndex((a) => a.id === avatarId));
  const go = (delta: number) => setAvatarId(avatars[(index + delta + avatars.length) % avatars.length].id);
  const a = avatars[index];
  return (
    <section className="avatar-step">
      <h1>Avatar selection</h1>
      <div className="carousel">
        <button type="button" className="carousel-arrow" aria-label="Previous avatar" onClick={() => go(-1)}>
          ←
        </button>
        {/* eslint-disable-next-line @next/next/no-img-element -- small local SVGs */}
        <img className="carousel-pick" src={a.image_path} alt={a.name} width={112} height={112} />
        <button type="button" className="carousel-arrow" aria-label="Next avatar" onClick={() => go(1)}>
          →
        </button>
      </div>
      <p className="count">
        {index + 1} of {avatars.length}
      </p>
    </section>
  );
}

const PINENE = /pinene$/i;

function TerpeneStep({
  terpenes,
  picked,
  setPicked,
}: {
  terpenes: Terpene[];
  picked: number[];
  setPicked: (fn: (l: number[]) => number[]) => void;
}) {
  const [query, setQuery] = useState("");
  const pinenes = terpenes.filter((t) => PINENE.test(t.name));
  const main = terpenes.filter((t) => t.onboarding && !PINENE.test(t.name));
  const pineneOn = pinenes.some((t) => picked.includes(t.id));
  const full = picked.length >= MAX_TERPENES;
  const q = query.trim().toLowerCase();
  const found = q.length >= 2
    ? terpenes.filter((t) => !main.includes(t) && !PINENE.test(t.name) && t.name.toLowerCase().includes(q))
    : [];
  // Picked terpenes found by search stay visible as chips.
  const extra = terpenes.filter((t) => picked.includes(t.id) && !main.includes(t) && !PINENE.test(t.name));

  const chip = (t: Terpene, label = t.name) => {
    const on = picked.includes(t.id);
    return (
      <button
        key={t.id}
        type="button"
        className={`chip cloud-chip terp-chip ${on ? "selected" : ""}`}
        style={{ "--dot": terpeneColor(t.color) } as React.CSSProperties}
        aria-pressed={on}
        disabled={!on && full}
        title={t.effect_words}
        onClick={() => setPicked((l) => toggle(l, t.id, MAX_TERPENES))}
      >
        <span className="dot" aria-hidden="true" />
        <span className="terp-chip-text">
          {label}
          <small>{t.effect_words.split(",")[0]}</small>
        </span>
      </button>
    );
  };

  const alpha = pinenes.find((t) => /^alpha/i.test(t.name)) ?? pinenes[0];

  return (
    <section>
      <h2 className="step-title">Favorite terpenes</h2>
      <p className="muted">
        Pick up to {MAX_TERPENES}. Not sure? Skip, and we&apos;ll build your Terpene Profile from your favorite strains.
      </p>
      <div className="chips">
        {main.map((t) => chip(t))}
        {pinenes.length > 0 && (
          <button
            type="button"
            className={`chip cloud-chip terp-chip ${pineneOn ? "selected" : ""}`}
            style={{ "--dot": terpeneColor(alpha.color) } as React.CSSProperties}
            aria-pressed={pineneOn}
            disabled={!pineneOn && full}
            onClick={() =>
              setPicked((l) =>
                pineneOn ? l.filter((id) => !pinenes.some((p) => p.id === id)) : toggle(l, alpha.id, MAX_TERPENES),
              )
            }
          >
            <span className="dot" aria-hidden="true" />
            <span className="terp-chip-text">
              Pinene
              <small>Alert</small>
            </span>
          </button>
        )}
        {extra.map((t) => chip(t))}
      </div>
      {pineneOn && (
        <div className="chips sub-chips" aria-label="Which Pinene?">
          {pinenes.map((t) => chip(t, t.name.replace(/-Pinene$/i, "")))}
        </div>
      )}
      <input
        className="search cloud-search"
        type="search"
        placeholder="Search more terpenes"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label="Search terpenes"
      />
      {found.length > 0 && <div className="chips">{found.filter((t) => !picked.includes(t.id)).map((t) => chip(t))}</div>}
      <p className="count">
        {picked.length} of {MAX_TERPENES} picked
      </p>
    </section>
  );
}

function BuddyStep({
  buddies,
  buddyId,
  setBuddyId,
}: {
  buddies: Buddy[];
  buddyId: number | null;
  setBuddyId: (id: number) => void;
}) {
  const index = Math.max(0, buddies.findIndex((b) => b.id === buddyId));
  const b = buddies[index];
  const go = (delta: number) => setBuddyId(buddies[(index + delta + buddies.length) % buddies.length].id);
  return (
    <section className="avatar-step">
      <h1>Buddy selection</h1>
      <p className="muted">
        Your Buddy can help you navigate the site, or just be cool. They&apos;re each unique and can be swapped anytime.
      </p>
      <div className="carousel">
        <button type="button" className="carousel-arrow" aria-label="Previous buddy" onClick={() => go(-1)}>
          ←
        </button>
        <button
          type="button"
          className={`buddy-pick ${buddyId === b.id ? "selected" : ""}`}
          aria-pressed={buddyId === b.id}
          onClick={() => setBuddyId(b.id)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- small local images */}
          <img src={b.image_path} alt="" width={140} height={140} />
          <strong>{b.name}</strong>
          {b.blurb && <small>{b.blurb}</small>}
        </button>
        <button type="button" className="carousel-arrow" aria-label="Next buddy" onClick={() => go(1)}>
          →
        </button>
      </div>
    </section>
  );
}

function InviteStep({ username }: { username: string }) {
  const [copied, setCopied] = useState(false);
  const [link, setLink] = useState("");
  const [canShare, setCanShare] = useState(false);
  useEffect(() => {
    // window and navigator are only available in the browser.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLink(`${window.location.origin}/${username ? `?from=${encodeURIComponent(username)}` : ""}`);
    setCanShare(typeof navigator.share === "function");
  }, [username]);
  const text = "Come log strains with me on Let's Sesh and find your Terpene Profile.";

  async function share() {
    try {
      await navigator.share({ title: "Let's Sesh", text, url: link });
    } catch {
      /* closed the share sheet */
    }
  }
  async function copy() {
    await navigator.clipboard.writeText(link);
    setCopied(true);
  }

  return (
    <section>
      <h1>Invite your friends</h1>
      <p className="muted">Sesh is better together. Send your crew a link, and add friends by username anytime from the ☁️ Friends button.</p>
      <div className="invite-box cloud-search">
        <span className="invite-link">{link}</span>
      </div>
      <div className="chips">
        {canShare && (
          <button type="button" className="chip cloud-chip selected" onClick={share}>
            Share invite
          </button>
        )}
        <button type="button" className="chip cloud-chip" onClick={copy}>
          {copied ? "Copied!" : "Copy link"}
        </button>
      </div>
    </section>
  );
}
