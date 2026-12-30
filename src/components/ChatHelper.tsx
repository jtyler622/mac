"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { MAX_QUESTION, type ChatLine, type ChatTurn } from "@/lib/ai/chat";
import { STANDOUT } from "@/lib/ai/faq";
import ChatText from "./ChatText";
import { announcePopup, onAskChat, onOtherPopup } from "./popups";
import "./chat-helper.css";

const STARTERS = [
  "What are terpenes?",
  STANDOUT.ask,
  "Why does the same strain feel different for my friend?",
  "What do my terpenes say about me?",
  "How do I log a strain?",
  "What's on each page?",
];
const KEY = "sesh-chat-";
const OOPS = "I couldn't reach the Sesh Helper. Check your connection and try again.";

function readSaved(userId: string): ChatTurn[] {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(KEY + userId) ?? "[]");
    return Array.isArray(saved) ? (saved as ChatTurn[]) : [];
  } catch {
    return [];
  }
}

function forgetAll() {
  try {
    Object.keys(sessionStorage).filter((k) => k.startsWith(KEY)).forEach((k) => sessionStorage.removeItem(k));
  } catch {}
}

/** Reads the server's reply line by line as it arrives. */
async function* readLines(body: ReadableStream<Uint8Array>): AsyncGenerator<ChatLine> {
  const reader = body.pipeThrough(new TextDecoderStream() as ReadableWritablePair<string, Uint8Array>).getReader();
  let rest = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const lines = (rest + value).split("\n");
    rest = lines.pop() ?? "";
    for (const line of lines) if (line) yield JSON.parse(line) as ChatLine;
  }
}

/** The chatbot's face. JT: once the buddies are animated, they take this spot and become the chatbot. */
function HelperIcon({ size = 38 }: { size?: number }) {
  return (
    <svg viewBox="0 0 64 56" width={size} height={(size * 56) / 64} aria-hidden="true">
      <path d="M17 42a11 11 0 0 1 0-22 16 16 0 0 1 30-3 12.5 12.5 0 0 1 1 25H31l-9 9v-9z" fill="#fff8ef" />
      <circle cx="25" cy="28" r="2.6" fill="#2f2b18" />
      <circle cx="41" cy="28" r="2.6" fill="#2f2b18" />
      <path d="M28 34q5 5 10 0" stroke="#2f2b18" strokeWidth="2.4" fill="none" strokeLinecap="round" />
    </svg>
  );
}

/** The site chatbot: a talking cloud in the top left corner of every page. Visitors are invited to sign up. */
export default function ChatHelper() {
  // undefined until the browser has checked the sign-in, null for visitors.
  const [userId, setUserId] = useState<string | null | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [draft, setDraft] = useState("");
  const [answer, setAnswer] = useState<string | null>(null); // the reply being written, null when idle
  const [problem, setProblem] = useState<string | null>(null);
  const [left, setLeft] = useState<number | null>(null);
  const [spoken, setSpoken] = useState(""); // read out by screen readers once a reply is complete
  const [visitorAsked, setVisitorAsked] = useState(false); // a visitor tapped the question we answer without an account
  const titleId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const request = useRef<AbortController | null>(null);
  const pathname = usePathname();
  const busy = answer !== null;

  useEffect(() => onOtherPopup("chat", () => setOpen(false)), []);
  useEffect(() => {
    createClient().auth.getSession().then(({ data }) => setUserId(data.session?.user.id ?? null), () => setUserId(null));
  }, []);

  // The chat follows the member from page to page in this tab, and is gone once they sign out.
  // Next keeps pages you've left in memory, so coming back to one picks up the latest chat again.
  useEffect(() => {
    if (userId === undefined) return;
    /* eslint-disable react-hooks/set-state-in-effect -- the browser's storage is the source of truth here */
    if (userId) setTurns(readSaved(userId));
    else forgetAll();
    setAnswer(null);
    /* eslint-enable react-hooks/set-state-in-effect */
    return () => request.current?.abort();
  }, [userId]);

  function keep(next: ChatTurn[]) {
    setTurns(next);
    try {
      if (userId) sessionStorage.setItem(KEY + userId, JSON.stringify(next.slice(-40)));
    } catch {} // private browsing can block storage; the chat still works on this page
  }

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open, userId]);

  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [open, turns, answer, problem]);

  function close() {
    setOpen(false);
    buttonRef.current?.focus();
  }

  async function ask(question: string) {
    const text = question.trim();
    if (!text || busy) return;
    const next: ChatTurn[] = [...turns, { role: "user", text }];
    setTurns(next);
    setDraft("");
    setProblem(null);
    setSpoken("");
    setAnswer("");
    const control = new AbortController();
    request.current = control;
    let said = "";
    let failed: string | null = null;
    let finished = false;
    let related: string[] | undefined;
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ turns: next.slice(-20) }),
        signal: control.signal,
      });
      if (!res.ok || !res.body) {
        failed = ((await res.json().catch(() => null)) as { message?: string } | null)?.message ?? OOPS;
      } else {
        for await (const line of readLines(res.body)) {
          if (line.type === "text") setAnswer((said += line.text));
          else if (line.type === "error") failed = line.message;
          else if (line.type === "related") related = line.questions;
          else {
            finished = true;
            setLeft(line.left ?? null);
          }
        }
        if (!finished && !failed) failed = OOPS;
      }
    } catch {
      if (control.signal.aborted) return; // cleared, or left the page
      failed = OOPS;
    }
    if (control.signal.aborted) return;
    if (failed) {
      // Take the unanswered question back into the box, so it can be sent again or changed.
      setTurns(turns);
      setDraft(text);
      setProblem(failed);
    } else {
      keep([...next, { role: "assistant", text: said, related }]);
      setSpoken([said.replace(/\*\*|\]\([^)]*\)|\[/g, ""), ...(related ?? [])].join(" "));
    }
    setAnswer(null);
    inputRef.current?.focus();
  }

  function clear() {
    request.current?.abort();
    keep([]);
    setAnswer(null);
    setProblem(null);
    setSpoken("");
    inputRef.current?.focus();
  }

  // No dependency list on purpose: it always needs the latest chat.
  useEffect(() =>
    onAskChat((question) => {
      announcePopup("chat");
      setOpen(true);
      if (userId) void ask(question);
      else setVisitorAsked(question === STANDOUT.ask);
    }),
  );

  function toggle() {
    if (!open) announcePopup("chat");
    setOpen(!open);
  }

  const leaving = () => setOpen(false);
  const signUp = `?next=${encodeURIComponent(pathname)}`;

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="chat-fab"
        aria-label={open ? "Close the Sesh Helper chat" : "Ask the Sesh Helper, a chatbot"}
        aria-expanded={open}
        onClick={toggle}
      >
        <HelperIcon />
      </button>
      <button type="button" className="chat-ask" aria-expanded={open} onClick={toggle}>Any questions?</button>

      {/* Drawn over the whole page, so the header and side bars never cover it. */}
      {open && userId !== undefined && createPortal(
        <section
          className="chat-popup"
          role="dialog"
          aria-labelledby={titleId}
          onKeyDown={(e) => {
            if (e.key === "Escape") close();
          }}
        >
          <div className="chat-head">
            <HelperIcon size={36} />
            <div>
              <h2 id={titleId}>Sesh Helper</h2>
              <p>Chatbot. It can be wrong, and it isn&apos;t medical advice.</p>
            </div>
            <button type="button" className="chat-close" aria-label="Close chat" onClick={close}>×</button>
          </div>

          {userId ? (
            <>
              <div className="chat-log" ref={logRef} tabIndex={0} role="group" aria-label="Conversation">
                <div className="chat-bubble bot">
                  <p>Hey! Ask me about terpenes, why strains feel different for everyone, or how anything here works.</p>
                </div>
                {turns.length === 0 && !busy && (
                  <ul className="chat-starters" aria-label="Questions to start with">
                    {STARTERS.map((s) => (
                      <li key={s}><button type="button" onClick={() => void ask(s)}>{s}</button></li>
                    ))}
                  </ul>
                )}
                {turns.map((t, i) => (
                  <div key={i} className={`chat-bubble ${t.role === "user" ? "me" : "bot"}`}>
                    <span className="sr-only">{t.role === "user" ? "You: " : "Sesh Helper: "}</span>
                    {t.role === "user" ? <p>{t.text}</p> : <ChatText text={t.text} onNavigate={leaving} />}
                    {t.related && (
                      <ul className="chat-starters" aria-label="Related questions">
                        {t.related.map((r) => (
                          <li key={r}><button type="button" disabled={busy} onClick={() => void ask(r)}>{r}</button></li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
                {busy && (
                  <div className="chat-bubble bot">
                    {answer ? <ChatText text={answer} onNavigate={leaving} /> : <span className="chat-dots" aria-hidden="true"><i /><i /><i /></span>}
                  </div>
                )}
              </div>
              <p className="sr-only" role="status">{busy ? "The Sesh Helper is writing…" : spoken}</p>
              {problem && <p className="chat-problem" role="alert">{problem}</p>}
              <form
                className="chat-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  void ask(draft);
                }}
              >
                <label className="sr-only" htmlFor={`${titleId}-q`}>Your question</label>
                <textarea
                  id={`${titleId}-q`}
                  ref={inputRef}
                  rows={2}
                  maxLength={MAX_QUESTION}
                  placeholder="Ask anything…"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    // Enter sends, Shift+Enter makes a new line.
                    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      void ask(draft);
                    }
                  }}
                />
                <button type="submit" className="button-primary" disabled={busy || !draft.trim()}>Send</button>
              </form>
              <div className="chat-foot">
                <span>{left === null ? "" : `Last answer written by AI. ${left} ${left === 1 ? "question" : "questions"} left today`}</span>
                {(turns.length > 0 || busy) && <button type="button" className="link-button" onClick={clear}>Clear chat</button>}
              </div>
            </>
          ) : (
            <div className="chat-visitor">
              {visitorAsked && (
                <div className="chat-log" role="status">
                  <div className="chat-bubble me"><p>{STANDOUT.ask}</p></div>
                  <div className="chat-bubble bot"><ChatText text={STANDOUT.say} onNavigate={leaving} /></div>
                </div>
              )}
              <p>Make a free account to ask me about terpenes, your body chemistry and how the site works.</p>
              <Link href={`/sign-up${signUp}`} className="button-primary" onClick={leaving}>Sign up</Link>
              <Link href={`/sign-in${signUp}`} onClick={leaving}>I already have an account</Link>
            </div>
          )}
        </section>,
        document.body,
      )}
    </>
  );
}
