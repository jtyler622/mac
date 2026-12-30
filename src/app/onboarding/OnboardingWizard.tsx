"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { terpeneColor } from "@/lib/colors";
import { METHODS, UNSURE, type MethodKey } from "@/lib/consumption";
import { FIRST_FEELINGS } from "@/lib/feelings";
import { saveOnboarding, type SavedTerpene } from "./actions";
import MethodIcon from "./MethodIcon";
import { activityLabel } from "@/lib/activities";
import { HOME_PATH } from "@/lib/home";
import BrandCloud from "@/components/BrandCloud";
import FluffyCloud from "@/components/FluffyCloud";
import "./onboarding.css";

type Terpene = { id: number; name: string; effect_words: string; smells: string[]; color: string | null; onboarding: boolean; effectIds: number[] };
type Named = { id: number; name: string };
type Avatar = { id: number; name: string; image_path: string };
type Buddy = { id: number; name: string; blurb: string; image_path: string };

export type OnboardingData = {
  displayName: string;
  username: string;
  /** true when "Redo your picks" from Settings: also asks activities, and skips the invite. */
  redo: boolean;
  terpenes: Terpene[];
  effects: Named[];
  activities: Named[];
  avatars: Avatar[];
  buddies: Buddy[];
  popularStrains: Named[];
  current: {
    methods: MethodKey[];
    terpeneIds: number[];
    effectIds: number[];
    activityIds: number[];
    strains: Named[];
    avatarId: number | null;
    buddyId: number | null;
  };
};

type Step = "method" | "effects" | "strains" | "terpenes" | "avatar" | "activities" | "buddy" | "invite";

const MAX_TERPENES = 3;
const MAX_FEELINGS = 3;
const MAX_ACTIVITIES = 6;

function toggle(list: number[], id: number, max: number) {
  if (list.includes(id)) return list.filter((x) => x !== id);
  if (list.length >= max) return list;
  return [...list, id];
}

export default function OnboardingWizard({ data }: { data: OnboardingData }) {
  const router = useRouter();
  const steps = useMemo<Step[]>(() => {
    const s: Step[] = ["method", "effects", "strains", "terpenes", "avatar"];
    if (data.redo) s.push("activities");
    if (data.buddies.length > 0) s.push("buddy");
    if (!data.redo) s.push("invite");
    return s;
  }, [data.redo, data.buddies.length]);

  const [step, setStep] = useState(0);
  const [methods, setMethods] = useState<MethodKey[]>(data.current.methods);
  const [strains, setStrains] = useState<Named[]>(data.current.strains);
  const [terpeneIds, setTerpeneIds] = useState<number[]>(data.current.terpeneIds);
  const [effectIds, setEffectIds] = useState<number[]>(data.current.effectIds);
  const [activityIds, setActivityIds] = useState<number[]>(data.current.activityIds);
  const [avatarId, setAvatarId] = useState<number | null>(data.current.avatarId ?? data.avatars[0]?.id ?? null);
  const [buddyId, setBuddyId] = useState<number | null>(data.current.buddyId);
  const [error, setError] = useState<string | null>(null);
  const [phase, setPhase] = useState<"steps" | "done" | "entering">("steps");
  const [savedTerpenes, setSavedTerpenes] = useState<SavedTerpene[]>([]);
  const [saving, startSaving] = useTransition();

  const current = steps[step];
  const isLast = step === steps.length - 1;

  // On a new step, start at the top and let screen readers read its heading.
  const card = useRef<HTMLDivElement>(null);
  const firstShow = useRef(true);
  useEffect(() => {
    if (firstShow.current) {
      firstShow.current = false;
      return;
    }
    window.scrollTo({ top: 0 });
    const heading = card.current?.querySelector("h1");
    heading?.setAttribute("tabindex", "-1");
    heading?.focus({ preventScroll: true });
  }, [step, phase]);

  function finish() {
    setError(null);
    startSaving(async () => {
      const result = await saveOnboarding({
        methods,
        terpeneIds,
        effectIds,
        activityIds,
        strainIds: strains.map((s) => s.id),
        avatarId,
        buddyId,
      });
      if (result.error) {
        setError(result.error);
        return;
      }
      setSavedTerpenes(result.terpenes ?? []);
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
      <Cloud seed={12}>
        <div role="status">
          <p className="brand big"><BrandCloud text="Let's Sesh!" /></p>
          <p className="entering-line">Creating your Terpene Profile…</p>
          <p className="muted small">Entering site</p>
        </div>
      </Cloud>
    );
  }

  if (phase === "done") {
    const avatar = data.avatars.find((a) => a.id === avatarId);
    const liked = METHODS.filter((m) => methods.includes(m.key)).map((m) => m.name);
    const feelings = effectIds.flatMap((id) => data.effects.find((e) => e.id === id)?.name ?? []);
    return (
      <div ref={card} className="pc-wrap">
        <Cloud seed={11} className="pc-done">
          {/* eslint-disable-next-line @next/next/no-img-element -- small local SVGs */}
          {avatar && <img src={avatar.image_path} alt="" width={96} height={96} className="carousel-pick pc-me" />}
          <h1>You&apos;re all set{data.displayName ? `, ${data.displayName}` : ""}!</h1>
          <dl className="pc-sum">
            {liked.length > 0 && <div><dt>You like to use</dt><dd>{liked.join(" · ")}</dd></div>}
            {feelings.length > 0 && <div><dt>You want to feel</dt><dd>{feelings.join(" · ")}</dd></div>}
            {savedTerpenes.length > 0 ? (
              <div>
                <dt>Your Terpene Profile</dt>
                <dd className="pc-ovals">
                  {savedTerpenes.map((t) => (
                    <span key={t.name}><i style={{ background: terpeneColor(t.color) }} aria-hidden="true" />{t.name}</span>
                  ))}
                </dd>
              </div>
            ) : (
              <div><dt>Your Terpene Profile grows as you log strains.</dt></div>
            )}
          </dl>
          <button type="button" className="button-primary cloud-button pc-go" onClick={enter}>
            Let&apos;s Sesh!
          </button>
          <p className="muted small">Change anything, anytime, in Settings.</p>
        </Cloud>
      </div>
    );
  }

  return (
    <div ref={card} className="pc-wrap">
      <p className="brand"><BrandCloud /></p>
      <Cloud seed={5 + step}>
        <ol className="pc-dots" aria-label={`Step ${step + 1} of ${steps.length}`}>
          {steps.map((s, i) => (
            <li key={s} className={i === step ? "active" : i < step ? "done" : ""} aria-current={i === step ? "step" : undefined} />
          ))}
        </ol>

      {current === "method" && <MethodStep picked={methods} setPicked={setMethods} />}

      {current === "effects" && <FeelingStep effects={data.effects} picked={effectIds} setPicked={setEffectIds} />}

      {current === "strains" && <StrainStep popular={data.popularStrains} picked={strains} setPicked={setStrains} />}

      {current === "terpenes" && (
        <TerpeneStep terpenes={data.terpenes} effects={data.effects} feelingIds={effectIds} picked={terpeneIds} setPicked={setTerpeneIds} />
      )}

      {current === "avatar" && <AvatarStep avatars={data.avatars} avatarId={avatarId} setAvatarId={setAvatarId} />}

      {current === "activities" && (
        <section>
          <h1>Select your favorite activities while you sesh</h1>
          <p className="muted">Pick up to {MAX_ACTIVITIES}. These help pair you with strains that fit what you enjoy.</p>
          <div className="chips pc-mid">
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

      <div className="wizard-nav pc-nav">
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
      </Cloud>
    </div>
  );
}

/** The fluffy cloud each step sits in. */
function Cloud({ seed, className = "", children }: { seed: number; className?: string; children: React.ReactNode }) {
  return (
    <div className={`pc-cloud ${className}`}>
      <FluffyCloud seed={seed} width={680} height={560} />
      <div className="pc-in">{children}</div>
    </div>
  );
}

function MethodStep({ picked, setPicked }: { picked: MethodKey[]; setPicked: (fn: (l: MethodKey[]) => MethodKey[]) => void }) {
  const unsure = picked.includes(UNSURE);
  return (
    <section>
      <h1>Select your consumption method</h1>
      <p className="muted">Pick all that you like.</p>
      <div className="pc-tiles">
        {METHODS.map((m) => (
          <button
            key={m.key}
            type="button"
            className={`pc-tile ${picked.includes(m.key) ? "selected" : ""}`}
            aria-pressed={picked.includes(m.key)}
            onClick={() =>
              setPicked((l) => (l.includes(m.key) ? l.filter((k) => k !== m.key) : [...l.filter((k) => k !== UNSURE), m.key]))
            }
          >
            <MethodIcon method={m.key} />
            <strong>{m.name}</strong>
            <small>{m.hint}</small>
          </button>
        ))}
        <button
          type="button"
          className={`pc-tile pc-wide ${unsure ? "selected" : ""}`}
          aria-pressed={unsure}
          onClick={() => setPicked(() => (unsure ? [] : [UNSURE]))}
        >
          <MethodIcon method={UNSURE} />
          <strong>I don&apos;t know</strong>
        </button>
      </div>
    </section>
  );
}

function FeelingStep({
  effects,
  picked,
  setPicked,
}: {
  effects: Named[];
  picked: number[];
  setPicked: (fn: (l: number[]) => number[]) => void;
}) {
  const [all, setAll] = useState(false);
  const order = Object.keys(FIRST_FEELINGS);
  const first = effects.filter((e) => e.name in FIRST_FEELINGS).sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name));
  const rest = effects.filter((e) => !(e.name in FIRST_FEELINGS));
  // Anything already picked stays in view, even with the rest hidden.
  const shown = [...first, ...rest.filter((e) => all || picked.includes(e.id))];
  return (
    <section>
      <h1>Select your ideal stoned feelings</h1>
      <p className="muted">Pick up to {MAX_FEELINGS}.</p>
      <div className="chips pc-mid">
        {shown.map((e) => (
          <button
            key={e.id}
            type="button"
            className={`chip cloud-chip ${picked.includes(e.id) ? "selected" : ""}`}
            aria-pressed={picked.includes(e.id)}
            disabled={!picked.includes(e.id) && picked.length >= MAX_FEELINGS}
            onClick={() => setPicked((l) => toggle(l, e.id, MAX_FEELINGS))}
          >
            {FIRST_FEELINGS[e.name] && <span aria-hidden="true">{FIRST_FEELINGS[e.name]}</span>}
            {e.name}
          </button>
        ))}
        {rest.length > 0 && (
          <button type="button" className="chip pc-more" aria-expanded={all} onClick={() => setAll(!all)}>
            {all ? "Fewer feelings −" : "More feelings +"}
          </button>
        )}
      </div>
      <p className="count">{picked.length} of {MAX_FEELINGS} picked</p>
    </section>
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
  // Popular strains show as picked in their own list, so only list the others here.
  const others = picked.filter((s) => !popular.some((p) => p.id === s.id));

  return (
    <section>
      <h1>Select your favorite strains</h1>
      <p className="muted">Pick up to 3. New to this? Skip it.</p>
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
              <button type="button" onClick={() => { add(s); setQuery(""); }} disabled={picked.length >= 3}>
                {s.name}
              </button>
            </li>
          ))}
        </ul>
      )}
      {others.length > 0 && (
        <div className="chips pc-mid" aria-label="Your picks">
          {others.map((s) => (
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
          <div className="chips pc-mid">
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
  return (
    <section>
      <h1>Pick your avatar</h1>
      <p className="muted">Earn Joint Points to unlock more.</p>
      <div className="avatars pc-avs">
        {avatars.map((a) => (
          <button
            key={a.id}
            type="button"
            className={`avatar ${avatarId === a.id ? "selected" : ""}`}
            aria-pressed={avatarId === a.id}
            aria-label={a.name}
            onClick={() => setAvatarId(a.id)}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- small local SVGs */}
            <img src={a.image_path} alt="" width={84} height={84} />
          </button>
        ))}
      </div>
    </section>
  );
}

const PINENE = /pinene$/i;

const MAX_MATCHES = 4;

function TerpeneStep({
  terpenes,
  effects,
  feelingIds,
  picked,
  setPicked,
}: {
  terpenes: Terpene[];
  effects: Named[];
  feelingIds: number[];
  picked: number[];
  setPicked: (fn: (l: number[]) => number[]) => void;
}) {
  const [query, setQuery] = useState("");
  // The terpenes that give the most of the feelings they picked come first.
  const score = (t: Terpene) => t.effectIds.filter((id) => feelingIds.includes(id)).length;
  const matches = terpenes
    .filter((t) => score(t) > 0)
    .sort((a, b) => score(b) - score(a) || Number(b.onboarding) - Number(a.onboarding) || a.id - b.id)
    .slice(0, MAX_MATCHES);
  const matchedOn = feelingIds
    .filter((id) => matches.some((t) => t.effectIds.includes(id)))
    .flatMap((id) => effects.find((e) => e.id === id)?.name ?? []);
  // Pinene is one chip that opens into Alpha and Beta, unless one of them is already a match.
  const splitPinene = matches.some((t) => PINENE.test(t.name));
  const isPinene = (t: Terpene) => !splitPinene && PINENE.test(t.name);
  const pinenes = terpenes.filter(isPinene);
  const main = terpenes.filter((t) => t.onboarding && !isPinene(t) && !matches.includes(t));
  const pineneOn = pinenes.some((t) => picked.includes(t.id));
  const full = picked.length >= MAX_TERPENES;
  const q = query.trim().toLowerCase();
  const found = q.length >= 2
    ? terpenes.filter((t) => !main.includes(t) && !matches.includes(t) && !isPinene(t) && t.name.toLowerCase().includes(q))
    : [];
  // Picked terpenes found by search stay visible as chips.
  const extra = terpenes.filter((t) => picked.includes(t.id) && !main.includes(t) && !matches.includes(t) && !isPinene(t));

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
      <h1>Select your favorite terpenes</h1>
      <p className="muted">
        Pick up to {MAX_TERPENES}, or skip and we&apos;ll pick from your answers.
      </p>
      {matches.length > 0 && (
        <>
          <p className="label">Matches {new Intl.ListFormat("en").format(matchedOn)}</p>
          <div className="chips pc-mid">{matches.map((t) => chip(t))}</div>
          <p className="label">More terpenes</p>
        </>
      )}
      <div className="chips pc-mid">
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
        <div className="chips sub-chips pc-mid" aria-label="Which Pinene?">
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
      {found.length > 0 && <div className="chips pc-mid">{found.filter((t) => !picked.includes(t.id)).map((t) => chip(t))}</div>}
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
      <div className="chips pc-mid">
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
