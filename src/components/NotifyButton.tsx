"use client";

import { useEffect, useState } from "react";
import { readPushState, turnOffPush, turnOnPush, type PushState } from "@/lib/push";

/** Turns "How do you feel?" notifications on. In Settings (`settings`) it can turn them off too. */
export default function NotifyButton({ settings = false }: { settings?: boolean }) {
  const [state, setState] = useState<PushState>("loading");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    readPushState().then(setState, () => setState("unsupported"));
  }, []);

  async function turnOn() {
    setBusy(true);
    setError(null);
    const result = await turnOnPush();
    setBusy(false);
    setState(result.state);
    setError(result.error ?? null);
  }
  async function turnOff() {
    setBusy(true);
    await turnOffPush().catch(() => {});
    setBusy(false);
    setState(await readPushState());
  }

  if (state === "loading") return null;
  return (
    <div className="notify" aria-live="polite">
      {state === "off" && !settings && <p className="small">Want it on your screen when the site is closed?</p>}
      {state === "off" && <button type="button" className="button-primary small-button" onClick={turnOn} disabled={busy}>🔔 Notify me</button>}
      {state === "on" && (
        <p className="small">
          🔔 Notifications are on for this device.{" "}
          {settings && <button type="button" className="link-button" onClick={turnOff} disabled={busy}>Turn off</button>}
        </p>
      )}
      {state === "needs-home-screen" && (
        <p className="small">🔔 For notifications on iPhone, tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>, and open Let&apos;s Sesh from there.</p>
      )}
      {state === "blocked" && <p className="small">🔕 Notifications are blocked for this site. You can allow them in your browser&apos;s settings.</p>}
      {state === "unsupported" && <p className="small">This browser can&apos;t get notifications, so we&apos;ll ask you here on the site.</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
    </div>
  );
}
