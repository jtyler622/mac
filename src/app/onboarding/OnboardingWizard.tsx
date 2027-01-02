"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { terpeneColor } from "@/lib/colors";
import { METHODS, UNSURE } from "@/lib/consumption";
import { FIRST_FEELINGS } from "@/lib/feelings";
import { saveOnboarding, type SavedTerpene } from "./actions";
import MethodIcon from "./MethodIcon";
import { activityLabel } from "@/lib/activities";
import { QUESTIONS, SETUP_VERSION, type Answers, type Draft, type Named, type Question } from "@/lib/setup";
import { FIRST_TOPICS } from "./first-topics";
import BrandCloud from "@/components/BrandCloud";
import FluffyCloud from "@/components/FluffyCloud";
import InviteLink from "@/components/InviteLink";
import "./onboarding.css";

type Terpene = { id: number; name: string; effect_words: string; smells: string[]; color: string | null; onboarding: boolean; effectIds: number[] };
type Avatar = { id: number; name: string; image_path: string };
type Activity = Named & { onboarding: boolean };
type Topic = Named & { slug: string };

export type OnboardingData = {
  userId: string;
  displayName: string;
  /** "Change your picks" from Settings: they've done the setup, so no draft and no invite. */
  editing: boolean;
  /** They had a profile before this setup existed. */
  returning: boolean;
  /** Where to go at the end. */
  goTo: string;
  terpenes: Terpene[];
  effects: Named[];
  activities: Activity[];
  topics: Topic[];
  avatars: Avatar[];
  popularStrains: Named[];
  /** The step they left off at, if any. */
  startAt: string | null;
  answers: Answers;
  unsure: Question[];
};

type Step = Question | "invite";

const MAX_TERPENES = 3;
const MAX_FEELINGS = 3;
const MAX_ACTIVITIES = 6;

function toggle(list: number[], id: number, max: number) {
  if (list.includes(id)) return list.filter((x) => x !== id);
  if (list.length >= max) return list;
  return [...list, id];
}

const isEmpty = (q: Question, a: Answers) =>
  ({
    method: !a.methods.length,
    effects: !a.effectIds.length,
    activities: !a.activityIds.length,
    topics: !a.topicIds.length,
    strains: !a.strains.length,
    terpenes: !a.terpeneIds.length,
    avatar: a.avatarId === null,
  })[q];

const CLEARED: { [Q in Question]: Partial<Answers> } = {
  method: { methods: [] },
  effects: { effectIds: [] },
  activities: { activityIds: [] },
  topics: { topicIds: [] },
  strains: { strains: [] },
  terpenes: { terpeneIds: [] },
  avatar: { avatarId: null },
};

export default function OnboardingWizard({ initial }: { initial: OnboardingData }) {
  // Finishing refreshes the page behind this, so hold on to what it opened with.
  const [data] = useState(initial);
  const steps = useMemo<Step[]>(() => [...QUESTIONS, ...(data.editing ? [] : (["invite"] as const))], [data.editing]);

  const [step, setStep] = useState(() => Math.max(0, steps.indexOf(data.startAt as Step)));
  const [answers, setAnswers] = useState<Answers>(data.answers);
  const [unsure, setUnsure] = useState<Question[]>(() =>
    QUESTIONS.filter((q) => isEmpty(q, data.answers) && (data.editing || data.unsure.includes(q))),
  );
  const [error, setError] = useState<string | null>(null);
  const [phase, setPhase] = useState<"steps" | "done" | "entering">("steps");
  const [savedTerpenes, setSavedTerpenes] = useState<SavedTerpene[]>([]);
  const [saving, startSaving] = useTransition();

  const current = steps[step];
  const isLast = step === steps.length - 1;
  const answered = current === "invite" || unsure.includes(current) || !isEmpty(current, answers);

  /** Changes one answer. Picking something takes "Unsure Yet" off that question. */
  function setter<K extends keyof Answers>(q: Question, key: K) {
    return (change: (old: Answers[K]) => Answers[K]) => {
      setAnswers((a) => ({ ...a, [key]: change(a[key]) }));
      setUnsure((u) => u.filter((x) => x !== q));
    };
  }
  function toggleUnsure(q: Question) {
    if (unsure.includes(q)) return setUnsure((u) => u.filter((x) => x !== q));
    setAnswers((a) => ({ ...a, ...CLEARED[q] }));
    setUnsure((u) => [...u, q]);
  }

  // Save as they go, so leaving partway picks up at the same step with the same answers.
  const waiting = useRef<Draft | null>(null);
  const sending = useRef<Promise<unknown>>(Promise.resolve());
  const sendDraft = useCallback(() => {
    const draft = waiting.current;
    if (!draft) return;
    waiting.current = null;
    // One at a time, so an older answer never lands on top of a newer one. If it can't be saved
    // (no connection, or the SQL hasn't run), they can still carry on.
    sending.current = sending.current.then(() =>
      createClient().from("user_preferences").upsert({ user_id: data.userId, setup_draft: draft }).then(undefined, () => {}),
    );
  }, [data.userId]);
  const opened = useRef(true);
  const lastStep = useRef(step);
  useEffect(() => {
    if (opened.current) {
      opened.current = false;
      return;
    }
    if (data.editing || phase !== "steps" || saving) return;
    waiting.current = { version: SETUP_VERSION, step: steps[step], answers, unsure };
    const moved = lastStep.current !== step;
    lastStep.current = step;
    const timer = setTimeout(sendDraft, moved ? 0 : 500);
    return () => clearTimeout(timer);
  }, [answers, unsure, step, steps, phase, saving, data.editing, sendDraft]);
  useEffect(() => {
    const leaving = () => sendDraft();
    window.addEventListener("pagehide", leaving);
    return () => window.removeEventListener("pagehide", leaving);
  }, [sendDraft]);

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
      waiting.current = null;
      await sending.current;
      const { strains, ...rest } = answers;
      try {
        const result = await saveOnboarding({ ...rest, strainIds: strains.map((s) => s.id), unsure });
        if (result.error) {
          setError(result.error);
          return;
        }
        setSavedTerpenes(result.terpenes ?? []);
        setPhase("done");
      } catch {
        setError("We couldn't reach Let's Sesh. Check your connection and try again.");
      }
    });
  }

  function enter() {
    setPhase("entering");
    setTimeout(() => {
      // A full page load: nothing from before the setup lingers, and this page starts over next time.
      window.location.assign(data.editing ? "/profile" : data.goTo);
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
    const avatar = data.avatars.find((a) => a.id === answers.avatarId);
    const liked = METHODS.filter((m) => answers.methods.includes(m.key)).map((m) => m.name);
    const feelings = answers.effectIds.flatMap((id) => data.effects.find((e) => e.id === id)?.name ?? []);
    const doing = answers.activityIds.flatMap((id) => data.activities.find((a) => a.id === id)?.name ?? []);
    const into = answers.topicIds.flatMap((id) => data.topics.find((t) => t.id === id)?.name ?? []);
    return (
      <div ref={card} className="pc-wrap">
        <Cloud seed={11} className="pc-done">
          {/* eslint-disable-next-line @next/next/no-img-element -- small local SVGs */}
          {avatar && <img src={avatar.image_path} alt="" width={96} height={96} className="carousel-pick pc-me" />}
          <h1>You&apos;re all set{data.displayName ? `, ${data.displayName}` : ""}!</h1>
          <dl className="pc-sum">
            {liked.length > 0 && <div><dt>You like to use</dt><dd>{liked.join(" · ")}</dd></div>}
            {feelings.length > 0 && <div><dt>You want to feel</dt><dd>{feelings.join(" · ")}</dd></div>}
            {doing.length > 0 && <div><dt>While you sesh</dt><dd>{doing.join(" · ")}</dd></div>}
            {into.length > 0 && (
              <div><dt>You&apos;re into</dt><dd>{into.slice(0, 5).join(" · ")}{into.length > 5 ? ` · ${into.length - 5} more` : ""}</dd></div>
            )}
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

        {step === 0 && !data.editing && data.returning && (
          <p className="pc-news">Profiles got an upgrade! Your old picks are filled in, so check them and add what&apos;s new.</p>
        )}

        {current === "method" && <MethodStep picked={answers.methods} setPicked={setter("method", "methods")} />}
        {current === "effects" && <FeelingStep effects={data.effects} picked={answers.effectIds} setPicked={setter("effects", "effectIds")} />}
        {current === "activities" && (
          <section>
            <h1>Select your favorite activities while you sesh</h1>
            <p className="muted">Pick up to {MAX_ACTIVITIES}.</p>
            <ChipList
              what="activities"
              items={data.activities.map((a) => ({ id: a.id, label: activityLabel(a.name), first: a.onboarding }))}
              picked={answers.activityIds}
              max={MAX_ACTIVITIES}
              setPicked={setter("activities", "activityIds")}
            />
          </section>
        )}
        {current === "topics" && (
          <section>
            <h1>Select the topics you&apos;re into</h1>
            <p className="muted">Pick all that you like. You&apos;ll follow them in Posts.</p>
            <ChipList
              what="topics"
              items={data.topics.map((t) => ({ id: t.id, label: t.name, first: FIRST_TOPICS.includes(t.slug) }))}
              picked={answers.topicIds}
              setPicked={setter("topics", "topicIds")}
            />
          </section>
        )}
        {current === "strains" && <StrainStep popular={data.popularStrains} picked={answers.strains} setPicked={setter("strains", "strains")} />}
        {current === "terpenes" && (
          <TerpeneStep
            terpenes={data.terpenes}
            effects={data.effects}
            feelingIds={answers.effectIds}
            picked={answers.terpeneIds}
            setPicked={setter("terpenes", "terpeneIds")}
          />
        )}
        {current === "avatar" && (
          <AvatarStep avatars={data.avatars} avatarId={answers.avatarId} setAvatarId={(id) => setter("avatar", "avatarId")(() => id)} />
        )}
        {current === "invite" && <InviteStep />}

        {current !== "invite" && (
          <button
            type="button"
            className={`pc-tile pc-wide pc-unsure ${unsure.includes(current) ? "selected" : ""}`}
            aria-pressed={unsure.includes(current)}
            onClick={() => toggleUnsure(current)}
          >
            <MethodIcon method={UNSURE} />
            <strong>Unsure Yet</strong>
          </button>
        )}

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
          <button
            type="button"
            className="button-primary"
            disabled={saving || !answered}
            onClick={() => (isLast ? finish() : setStep(step + 1))}
          >
            {isLast ? (saving ? "Saving…" : current === "invite" ? "Finish" : "Save") : "Next"}
          </button>
        </div>
      </div>
      {!answered && <p className="muted small" role="status">Pick at least one, or choose Unsure Yet.</p>}
      </Cloud>
      {data.editing ? (
        <p className="small"><Link href="/profile/edit">Back to Settings</Link></p>
      ) : (
        <form action="/auth/sign-out" method="post" className="pc-later small">
          <p>Your answers save as you go, so you can come back to this.</p>
          <button type="submit" className="link-button">Sign out</button>
        </form>
      )}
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

/** Chips to pick from, with the less common ones behind a "More" button. */
function ChipList({
  what,
  items,
  picked,
  setPicked,
  max = Infinity,
}: {
  what: string;
  items: { id: number; label: string; first: boolean }[];
  picked: number[];
  setPicked: (fn: (l: number[]) => number[]) => void;
  max?: number;
}) {
  const [all, setAll] = useState(false);
  // Anything already picked stays in view, even with the rest hidden.
  const shown = items.filter((i) => i.first || all || picked.includes(i.id));
  return (
    <>
      <div className="chips pc-mid">
        {shown.map((i) => (
          <button
            key={i.id}
            type="button"
            className={`chip cloud-chip ${picked.includes(i.id) ? "selected" : ""}`}
            aria-pressed={picked.includes(i.id)}
            disabled={!picked.includes(i.id) && picked.length >= max}
            onClick={() => setPicked((l) => toggle(l, i.id, max))}
          >
            {i.label}
          </button>
        ))}
        {items.some((i) => !i.first) && (
          <button type="button" className="chip pc-more" aria-expanded={all} onClick={() => setAll(!all)}>
            {all ? `Fewer ${what} −` : `More ${what} +`}
          </button>
        )}
      </div>
      <p className="count">{picked.length}{max < Infinity ? ` of ${max}` : ""} picked</p>
    </>
  );
}

function MethodStep({ picked, setPicked }: { picked: string[]; setPicked: (fn: (l: string[]) => string[]) => void }) {
  return (
    <section>
      <h1>Select your consumption method</h1>
      <p className="muted">Pick all that you like. Only you can see these.</p>
      <div className="pc-tiles">
        {METHODS.map((m) => (
          <button
            key={m.key}
            type="button"
            className={`pc-tile ${picked.includes(m.key) ? "selected" : ""}`}
            aria-pressed={picked.includes(m.key)}
            onClick={() => setPicked((l) => (l.includes(m.key) ? l.filter((k) => k !== m.key) : [...l, m.key]))}
          >
            <MethodIcon method={m.key} />
            <strong>{m.name}</strong>
            <small>{m.hint}</small>
          </button>
        ))}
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
      <p className="muted">Pick up to 3.</p>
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
        Pick up to {MAX_TERPENES}. With Unsure Yet, we&apos;ll pick from your other answers.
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

function InviteStep() {
  return (
    <section>
      <h1>Invite a friend</h1>
      <p className="muted">This one&apos;s optional. It&apos;s better together. Your personal link is the way in for new friends, and you can find it anytime from the ☁️ Friends button.</p>
      <InviteLink open />
    </section>
  );
}
