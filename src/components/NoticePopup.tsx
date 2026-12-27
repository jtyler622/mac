"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Notice = { id: number; title: string; body: string; link_label: string | null; link_href: string | null };

/** One-time messages to a person (like a Sesh Room ban), shown as a pop-up on their next page. "Peace!" closes it. */
export default function NoticePopup() {
  const [notice, setNotice] = useState<Notice | null>(null);
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const supabase = createClient();
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let stopped = false;
    supabase.auth.getSession().then(({ data }) => {
      if (!data.session || stopped) return;
      const uid = data.session.user.id;
      supabase.from("user_notices").select("id, title, body, link_label, link_href")
        .is("read_at", null).order("created_at").limit(1)
        .then(({ data: rows }) => { if (rows?.[0]) setNotice(rows[0] as Notice); });
      // New ones (like a Sesh Room invite, "jt invite: Let's Sesh") pop up right away.
      channel = supabase
        // A fresh name each time, so a second mount never reuses an already-subscribed channel.
        .channel(`notices-${uid}-${Math.random().toString(36).slice(2)}`)
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "user_notices", filter: `user_id=eq.${uid}` }, (p) => {
          const n = p.new as Notice;
          setNotice((cur) => cur ?? n);
        })
        .subscribe();
    });
    return () => { stopped = true; if (channel) supabase.removeChannel(channel); };
  }, []);

  useEffect(() => { if (notice) ref.current?.showModal(); }, [notice]);

  if (!notice) return null;
  const close = async () => {
    ref.current?.close();
    await createClient().rpc("dismiss_notice", { notice: notice.id });
    setNotice(null);
  };
  // Turn the "click here" words into the link.
  const label = notice.link_label ?? "";
  const at = label ? notice.body.indexOf(label) : -1;
  return (
    <dialog ref={ref} className="notice-dialog" aria-labelledby="notice-title" onCancel={(e) => { e.preventDefault(); close(); }}>
      <h2 id="notice-title">{notice.title}</h2>
      <p>
        {at >= 0 && notice.link_href ? (
          <>{notice.body.slice(0, at)}<a href={notice.link_href} onClick={close}>{label}</a>{notice.body.slice(at + label.length)}</>
        ) : notice.body}
      </p>
      <button type="button" className="button-primary" onClick={close}>Peace!</button>
    </dialog>
  );
}
