"use client";

import { useEffect, useState } from "react";

// Box-style breathing: in 4, hold 4, out 6. Slow exhales help the body settle.
const STEPS = [
  { label: "Breathe in", seconds: 4, cls: "in" },
  { label: "Hold", seconds: 4, cls: "hold" },
  { label: "Breathe out", seconds: 6, cls: "out" },
] as const;

export default function Breathe() {
  const [step, setStep] = useState(0);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return;
    const t = setTimeout(() => setStep((s) => (s + 1) % STEPS.length), STEPS[step].seconds * 1000);
    return () => clearTimeout(t);
  }, [running, step]);

  const s = STEPS[step];
  return (
    <div className="breathe card narrow">
      <h1>Take a breather</h1>
      <p className="muted">
        Feeling anxious or too high? It passes, and you&apos;re okay. Find a comfy spot, sip some water, and follow the cloud.
      </p>
      <div className={`breathe-cloud ${running ? s.cls : ""}`} style={{ "--breathe-s": `${s.seconds}s` } as React.CSSProperties} aria-hidden="true" />
      <p className="breathe-label" aria-live="polite">{running ? s.label : "Ready when you are"}</p>
      <button type="button" className="button-primary" onClick={() => { setStep(0); setRunning(!running); }}>
        {running ? "Stop" : "Start breathing"}
      </button>
      <ul className="muted small breathe-tips">
        <li>Breathe in through your nose for 4, hold for 4, and let it out slowly for 6.</li>
        <li>Snacks, water, a blanket and a favorite song all help.</li>
        <li>Chewing black peppercorns is an old trick (caryophyllene).</li>
        <li>If you feel unwell or unsafe, call 911.</li>
      </ul>
    </div>
  );
}
