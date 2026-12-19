"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

const REASONS = ["Banned from a Sesh Room", "Report a problem", "Account help", "Idea or feedback", "Other"];

/** Messages go to the Let's Sesh team (contact_messages table). */
export default function ContactForm({ initialReason }: { initialReason: string }) {
  const [reason, setReason] = useState(initialReason);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  if (sent) return <p role="status">Thanks! Our team got your message and will look at it soon. Peace ✌️</p>;

  return (
    <form
      className="room-start-form"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setErr("");
        const supabase = createClient();
        const { data } = await supabase.auth.getClaims();
        if (!data?.claims) { setBusy(false); return setErr("Please sign in again."); }
        const { error } = await supabase.from("contact_messages").insert({
          user_id: data.claims.sub, reason, subject: subject.trim(), body: body.trim(),
        });
        setBusy(false);
        if (error) setErr(`We couldn't send that. Please try again. (${error.message})`);
        else setSent(true);
      }}
    >
      <label className="room-field">
        <span className="room-field-label">Reason for Contact</span>
        <select value={reason} onChange={(e) => setReason(e.target.value)} required>
          <option value="" disabled>Pick one</option>
          {REASONS.map((r) => <option key={r}>{r}</option>)}
        </select>
      </label>
      <label className="room-field">
        <span className="room-field-label">Subject</span>
        <input value={subject} maxLength={120} onChange={(e) => setSubject(e.target.value)} required />
      </label>
      <label className="room-field">
        <span className="room-field-label">Message</span>
        {reason === "Banned from a Sesh Room" ? (
          <span className="room-field-help">Tell us what happened and why you think the ban was a mistake. An admin will review it.</span>
        ) : null}
        <textarea value={body} maxLength={4000} rows={6} onChange={(e) => setBody(e.target.value)} required />
      </label>
      {err ? <p className="age-error" role="alert">{err}</p> : null}
      <button type="submit" className="button-primary" disabled={busy || !reason || !subject.trim() || !body.trim()}>
        {busy ? "Sending…" : "Send to admins"}
      </button>
    </form>
  );
}
