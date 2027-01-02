"use client";

import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import JointIcon from "@/components/JointIcon";
import MasonJar from "@/components/MasonJar";
import { MAX_FEELINGS } from "@/lib/check-in";
import { insight, localNow, nextInsight, shortDay, tally, type JarCheckIn } from "@/lib/jar";
import { postError } from "@/lib/posts";
import { createClient } from "@/lib/supabase/client";
import type { RecentStrain } from "@/lib/recent";
import DailyQuestion from "./DailyQuestion";
import type { Jars } from "./load";
import "./jar.css";

type Named = { id: number; name: string };
const OFF_FEELINGS = ["Happy", "Calming", "Energetic", "Focused", "Sleepy"];
const never = () => () => {};

function Chips({ names, on, busy, onTap, onMore }: { names: string[]; on: string[]; busy: boolean; onTap: (name: string) => void; onMore?: () => void }) {
  return (
    <div className="chips tight jar-chips" role="group" aria-label="Feelings">
      {names.map((n) => (
        <button key={n} type="button" className={`chip${on.includes(n) ? " selected" : ""}`} aria-pressed={on.includes(n)} disabled={busy} onClick={() => onTap(n)}>{n}</button>
      ))}
      {onMore && <button type="button" className="chip" onClick={onMore}>More…</button>}
    </div>
  );
}

/**
 * "In my jar" at the top of the Journal (JT, 2027-01-02): a reason to come back every day while someone stays on the same
 * strain for weeks. One tap says how it's treating them, and each check-in tells them something new. A day without any
 * counts the same. Nothing here asks anyone to consume, and there's no streak to lose.
 */
export default function MyJar({ jars, effects, recent }: { jars: Jars; effects: Named[]; recent: RecentStrain[] }) {
  const router = useRouter();
  const today = useSyncExternalStore(never, () => localNow().day, () => null);
  const [jarId, setJarId] = useState<number | null>(null);
  // What was tapped since the page loaded, on top of what the server sent. Key: jar id, or 0 for a day off.
  const [tapped, setTapped] = useState<Record<number, JarCheckIn>>({});
  const [changing, setChanging] = useState(false);
  const [having, setHaving] = useState(false); // "I'm having some after all"
  const [all, setAll] = useState(false); // every feeling, not just the likely ones
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const title = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  const found = jars.open.find((j) => j.id === jarId) ?? jars.open[0];
  const jar = found && tapped[found.id]
    ? { ...found, checkIns: [...found.checkIns.filter((c) => c.day !== tapped[found.id].day), tapped[found.id]] }
    : found;
  const mine = jar?.checkIns.find((c) => c.day === today);
  const off = tapped[0]?.day === today ? tapped[0] : jars.daysOff.find((d) => d.day === today);
  const anyToday = Boolean(off) || jars.open.some((j) => tapped[j.id]?.day === today || j.checkIns.some((c) => c.day === today));
  const view = !today ? "wait" : mine ? "done" : off && !having ? "off" : !jar ? "none" : "ask";

  // The words inside the jar were swapped, so start reading from its title.
  useEffect(() => {
    if (moved.current) title.current?.focus({ preventScroll: true });
    moved.current = false;
  }, [view, jarId]);

  async function save(key: number, feelings: string[], now = localNow()) {
    const ids = feelings.flatMap((f) => effects.find((e) => e.name === f)?.id ?? []);
    setError(null);
    const { error: e } = await createClient().rpc("jar_check_in", { jar: key || null, on_day: now.day, at_hour: now.hour, feelings: ids });
    if (e) return setError(postError(e.message, "That didn't save. Please try again."));
    setTapped((t) => {
      const next = { ...t, [key]: { ...now, hour: t[key]?.day === now.day ? t[key].hour : mine && key ? mine.hour : now.hour, feelings } };
      if (key) delete next[0];
      return next;
    });
    if (key) setHaving(false);
  }

  // "How do you feel?" on the entry was answered today: that's a new jar's first check-in, so nobody is asked twice.
  const answered = jars.open.find((j) => j.firstAnswer && !tapped[j.id] && localNow(new Date(j.firstAnswer.at)).day === today);
  const counted = useRef(new Set<number>());
  useEffect(() => {
    if (!answered || counted.current.has(answered.id)) return;
    counted.current.add(answered.id);
    void save(answered.id, answered.firstAnswer!.feelings, localNow(new Date(answered.firstAnswer!.at)));
  });
  const act = (work: () => Promise<unknown>) => start(async () => void (await work()));
  const go = (work: () => void) => {
    moved.current = true;
    setError(null);
    setChanging(false);
    setAll(false);
    work();
  };

  const more = all ? undefined : () => setAll(true);
  const everyone = effects.map((e) => e.name);
  const toggled = (list: string[], name: string) => (list.includes(name) ? list.filter((x) => x !== name) : [...list, name].slice(0, MAX_FEELINGS));

  const dayOff = (
    <button type="button" className="button-ghost small-button jar-off" disabled={busy} onClick={() => act(async () => { moved.current = true; setHaving(false); await save(0, off?.feelings ?? []); })}>
      Not having any today
    </button>
  );

  function putIn(logId: number) {
    act(async () => {
      const { error: e } = await createClient().rpc("open_jar", { log: logId });
      if (e) setError(postError(e.message, "That didn't save. Please try again."));
      else router.refresh();
    });
  }
  function emptied() {
    act(async () => {
      const { error: e } = await createClient().rpc("close_jar", { jar: jar!.id });
      if (e) setError(postError(e.message, "That didn't save. Please try again."));
      else router.push(`/journal/jar/${jar!.id}`);
    });
  }

  const count = jar?.checkIns.length ?? 0;
  const news = view === "done" && jar ? insight(jar) : null;
  const felt = jar ? tally(jar.checkIns).slice(0, 3) : [];

  return (
    <section className="my-jar" aria-labelledby="jar-title">
      {jars.open.length > 1 && (
        <div className="chips tight jar-tabs" role="group" aria-label="My jars">
          {jars.open.map((j) => (
            <button key={j.id} type="button" className={`chip${j.id === jar!.id ? " selected" : ""}`} aria-pressed={j.id === jar!.id} onClick={() => go(() => { setJarId(j.id); setHaving(Boolean(off)); })}>{j.strain}</button>
          ))}
        </div>
      )}
      {anyToday && <p className="jar-point" role="status"><JointIcon /> <strong>+1 Joint Point</strong> for checking in today!</p>}

      <div className={`jar-row${view === "done" || view === "off" ? " two" : ""}`}>
        <div>
          <MasonJar clouds={jar?.checkIns.map((c) => c.feelings[0])}>
            {view === "wait" && <><p className="jar-kicker">In my jar</p><h2 id="jar-title">{jar?.strain ?? "My jar"}</h2></>}

            {view === "none" && (
              <>
                <h2 id="jar-title" ref={title} tabIndex={-1}>What&apos;s in your jar?</h2>
                <p>Pick the strain you&apos;re on, then check in with one tap a day.</p>
                <div className="chips tight jar-chips" role="group" aria-label="Strains you logged lately">
                  {recent.slice(0, 4).map((r) => <button key={r.logId} type="button" className="chip" disabled={busy} onClick={() => putIn(r.logId)}>{r.name}</button>)}
                  <Link href="/journal/new" className="chip">Another strain</Link>
                </div>
                {dayOff}
              </>
            )}

            {view === "ask" && jar && (
              <>
                <p className="jar-kicker">In my jar</p>
                <h2 id="jar-title" ref={title} tabIndex={-1}>{jar.strain}</h2>
                <p className="muted small">Opened {shortDay(jar.openedAt)}{count > 0 && ` · ${count} check-in${count === 1 ? "" : "s"}`}</p>
                {jar.asksSoon ? (
                  <>
                    <p>We&apos;ll ask how you feel in a little bit. That&apos;s your first check-in!</p>
                    <Link href={`/journal/${jar.logId}/feel`} className="button-ghost small-button">Answer now</Link>
                  </>
                ) : (
                  <>
                    <h3>How&apos;s it treating you today?</h3>
                    <Chips names={all ? everyone : jar.likely} on={[]} busy={busy} onMore={more} onTap={(n) => act(async () => { moved.current = true; await save(jar.id, [n]); setAll(false); })} />
                    {dayOff}
                  </>
                )}
              </>
            )}

            {view === "done" && jar && mine && (changing ? (
              <>
                <p className="jar-kicker">{jar.strain}</p>
                <h2 id="jar-title" ref={title} tabIndex={-1}>How&apos;s it treating you today?</h2>
                <Chips names={all ? everyone : [...new Set([...mine.feelings, ...jar.likely])]} on={mine.feelings} busy={busy} onMore={more} onTap={(n) => {
                  const next = toggled(mine.feelings, n);
                  if (next.length) act(() => save(jar.id, next));
                }} />
                <button type="button" className="button-primary small-button" onClick={() => { setChanging(false); setAll(false); title.current?.focus(); }}>Done</button>
              </>
            ) : (
              <>
                <p className="jar-kicker">New today</p>
                <h2 id="jar-title" ref={title} tabIndex={-1}>{news!.title}</h2>
                <p>{news!.text}</p>
                <p className="small">Today: {mine.feelings.join(", ")}. <button type="button" className="link-button" onClick={() => setChanging(true)}>Change or add more</button></p>
              </>
            ))}

            {view === "off" && off && (
              <>
                <h2 id="jar-title" ref={title} tabIndex={-1}>Day off? Nice.</h2>
                <p>{jar ? "Your jar will be here." : "Your journal will be here."} How are you feeling today?</p>
                <Chips names={all ? everyone : [...new Set([...off.feelings, ...OFF_FEELINGS])]} on={off.feelings} busy={busy} onMore={more} onTap={(n) => act(() => save(0, toggled(off.feelings, n)))} />
                {jar && <button type="button" className="link-button" onClick={() => go(() => setHaving(true))}>Check in on {jar.strain} instead</button>}
              </>
            )}
          </MasonJar>
          {error && <p className="form-error center" role="alert">{error}</p>}
          {jar && view !== "wait" && view !== "off" && (
            <p className="jar-links">
              <Link href="/journal/new">+ Add another jar</Link>
              <button type="button" className="link-button" disabled={busy} onClick={emptied}>This jar&apos;s empty</button>
            </p>
          )}
        </div>

        {(view === "done" || view === "off") && (
          <div className="jar-side">
            {view === "done" && jar && (
              <section className="jar-card" aria-labelledby="jar-you">
                <h3 id="jar-you">{jar.strain} and you</h3>
                <ul className="jar-bars">
                  {felt.map((f) => (
                    <li key={f.name}><span>{f.name}</span><span className="jar-track" aria-hidden="true"><i style={{ width: `${(f.count / count) * 100}%` }} /></span><span>{f.count} of {count}</span></li>
                  ))}
                </ul>
                <p className="muted small">{count} check-in{count === 1 ? "" : "s"}. Only you can see this.</p>
                <p className="jar-next"><span className="jar-kicker">Next check-in</span> {nextInsight(jar)}</p>
              </section>
            )}
            <DailyQuestion />
          </div>
        )}
      </div>
    </section>
  );
}
