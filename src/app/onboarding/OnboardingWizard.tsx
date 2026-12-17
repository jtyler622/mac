"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { terpeneColor } from "@/lib/colors";
import { saveOnboarding } from "./actions";
import { activityLabel } from "@/lib/activities";

type Terpene = { id: number; name: string; effect_words: string; smells: string[]; color: string | null };
type Named = { id: number; name: string };
type Avatar = { id: number; name: string; image_path: string };

export type OnboardingData = {
  displayName: string;
  terpenes: Terpene[];
  effects: Named[];
  activities: Named[];
  avatars: Avatar[];
  popularStrains: Named[];
};

const STEPS = ["terpenes", "effects", "activities", "strains", "avatar"] as const;
type Step = (typeof STEPS)[number];

function toggle(list: number[], id: number, max: number) {
  if (list.includes(id)) return list.filter((x) => x !== id);
  if (list.length >= max) return list;
  return [...list, id];
}

export default function OnboardingWizard({ data }: { data: OnboardingData }) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [terpeneIds, setTerpeneIds] = useState<number[]>([]);
  const [effectIds, setEffectIds] = useState<number[]>([]);
  const [activityIds, setActivityIds] = useState<number[]>([]);
  const [strains, setStrains] = useState<Named[]>([]);
  const [avatarId, setAvatarId] = useState<number | null>(data.avatars[0]?.id ?? null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [saving, startSaving] = useTransition();

  const current: Step = STEPS[step];
  const isLast = step === STEPS.length - 1;
  const canContinue = current !== "effects" || effectIds.length > 0;

  function finish() {
    setError(null);
    startSaving(async () => {
      const result = await saveOnboarding({
        terpeneIds,
        effectIds,
        activityIds,
        strainIds: strains.map((s) => s.id),
        avatarId,
      });
      if (result.error) {
        setError(result.error);
        return;
      }
      setDone(true);
      setTimeout(() => router.push("/profile"), 1800);
    });
  }

  if (done) {
    return (
      <div className="gate-card wide">
        <p className="brand">Let&apos;s Sesh</p>
        <h1>You&apos;re all set{data.displayName ? `, ${data.displayName}` : ""}!</h1>
        <p className="muted">Your Terpene Profile is ready. Taking you in…</p>
      </div>
    );
  }

  return (
    <div className="gate-card wide onboarding">
      <ol className="steps" aria-label="Progress">
        {STEPS.map((s, i) => (
          <li key={s} className={i === step ? "active" : i < step ? "done" : ""} aria-current={i === step ? "step" : undefined} />
        ))}
      </ol>

      {current === "terpenes" && (
        <section>
          <h1>Pick your favorite terpenes</h1>
          <p className="muted">Choose up to 3. Not sure? Skip, and we&apos;ll build your Terpene Profile from the feelings you pick next.</p>
          <div className="tiles">
            {data.terpenes.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`tile terpene ${terpeneIds.includes(t.id) ? "selected" : ""}`}
                style={{ "--tile": terpeneColor(t.color) } as React.CSSProperties}
                aria-pressed={terpeneIds.includes(t.id)}
                onClick={() => setTerpeneIds((l) => toggle(l, t.id, 3))}
              >
                <strong>{t.name}</strong>
                <span>{t.smells.join(", ")}</span>
                <span className="tile-sub">{t.effect_words}</span>
              </button>
            ))}
          </div>
          <p className="count">{terpeneIds.length} of 3 picked</p>
        </section>
      )}

      {current === "effects" && (
        <section>
          <h1>How do you like to feel?</h1>
          <p className="muted">Pick 1 to 3 feelings you go for most.</p>
          <div className="chips">
            {data.effects.map((e) => (
              <button
                key={e.id}
                type="button"
                className={`chip ${effectIds.includes(e.id) ? "selected" : ""}`}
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
          <h1>What do you like to do?</h1>
          <p className="muted">Pick up to 5 favorite activities.</p>
          <div className="chips">
            {data.activities.map((a) => (
              <button
                key={a.id}
                type="button"
                className={`chip ${activityIds.includes(a.id) ? "selected" : ""}`}
                aria-pressed={activityIds.includes(a.id)}
                onClick={() => setActivityIds((l) => toggle(l, a.id, 5))}
              >
                {activityLabel(a.name)}
              </button>
            ))}
          </div>
          <p className="count">{activityIds.length} of 5 picked</p>
        </section>
      )}

      {current === "strains" && <StrainStep popular={data.popularStrains} picked={strains} setPicked={setStrains} />}

      {current === "avatar" && (
        <section>
          <h1>Pick your avatar</h1>
          <div className="avatars">
            {data.avatars.map((a) => (
              <button
                key={a.id}
                type="button"
                className={`avatar ${avatarId === a.id ? "selected" : ""}`}
                aria-pressed={avatarId === a.id}
                aria-label={a.name}
                onClick={() => setAvatarId(a.id)}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={a.image_path} alt="" width={72} height={72} />
              </button>
            ))}
          </div>
        </section>
      )}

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
          {current !== "effects" && !isLast && (
            <button type="button" className="button-ghost" onClick={() => setStep(step + 1)}>
              Skip
            </button>
          )}
          <button
            type="button"
            className="button-primary"
            disabled={!canContinue || saving}
            onClick={() => (isLast ? finish() : setStep(step + 1))}
          >
            {isLast ? (saving ? "Saving…" : "Finish") : "Next"}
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
      const escaped = q.replace(/[\\%_]/g, (c) => `\\${c}`);
      const { data } = await createClient()
        .from("strains")
        .select("id, name")
        .ilike("name", `%${escaped}%`)
        .order("name")
        .limit(8);
      setResults(data ?? []);
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);

  const add = (s: Named) =>
    setPicked((l) => (l.some((x) => x.id === s.id) || l.length >= 3 ? l : [...l, s]));
  const remove = (id: number) => setPicked((l) => l.filter((x) => x.id !== id));
  const shown = query.trim().length >= 2 ? results : [];

  return (
    <section>
      <h1>Your top 3 strains</h1>
      <p className="muted">Search for your favorites, or pick from what&apos;s popular this week.</p>
      <input
        className="search"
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
      {popular.length > 0 && (
        <>
          <p className="label">Popular this week</p>
          <div className="chips">
            {popular.map((s) => (
              <button
                key={s.id}
                type="button"
                className={`chip ${picked.some((p) => p.id === s.id) ? "selected" : ""}`}
                onClick={() => (picked.some((p) => p.id === s.id) ? remove(s.id) : add(s))}
              >
                {s.name}
              </button>
            ))}
          </div>
        </>
      )}
      {picked.length > 0 && (
        <>
          <p className="label">Your picks</p>
          <ol className="picked">
            {picked.map((s) => (
              <li key={s.id}>
                {s.name}
                <button type="button" aria-label={`Remove ${s.name}`} onClick={() => remove(s.id)}>
                  ×
                </button>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}
