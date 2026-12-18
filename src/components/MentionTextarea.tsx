"use client";

import { useId, useMemo, useRef, useState } from "react";

export type FriendHandle = { username: string; display_name: string | null };

type Props = Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "onChange"> & {
  value: string;
  onChange: (value: string) => void;
  friends: FriendHandle[];
};

/** A textarea that suggests friends when you type "@". Up/Down to move, Enter or Tab to pick, Esc to close. */
export default function MentionTextarea({ value, onChange, friends, ...rest }: Props) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const listId = useId();
  const [query, setQuery] = useState<string | null>(null);
  const [active, setActive] = useState(0);

  const matches = useMemo(() => {
    if (query === null) return [];
    const q = query.toLowerCase();
    return friends
      .filter((f) => f.username.toLowerCase().startsWith(q) || (f.display_name ?? "").toLowerCase().includes(q))
      .slice(0, 6);
  }, [friends, query]);
  const open = matches.length > 0;

  // Find an "@word" right before the cursor.
  function readQuery(text: string, caret: number) {
    const m = /(^|\s)@([A-Za-z0-9_.]{0,24})$/.exec(text.slice(0, caret));
    setQuery(m ? m[2] : null);
    setActive(0);
  }

  function pick(f: FriendHandle) {
    const el = ref.current;
    if (!el) return;
    const caret = el.selectionStart;
    const before = value.slice(0, caret).replace(/@([A-Za-z0-9_.]{0,24})$/, `@${f.username} `);
    const next = before + value.slice(caret);
    onChange(next);
    setQuery(null);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(before.length, before.length);
    });
  }

  return (
    <div className="mention-box">
      <textarea
        {...rest}
        ref={ref}
        value={value}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        onChange={(e) => {
          onChange(e.target.value);
          readQuery(e.target.value, e.target.selectionStart);
        }}
        onKeyDown={(e) => {
          if (!open) return;
          if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => (i + 1) % matches.length); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => (i - 1 + matches.length) % matches.length); }
          else if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); pick(matches[active]); }
          else if (e.key === "Escape") { e.preventDefault(); setQuery(null); }
        }}
        onBlur={() => setTimeout(() => setQuery(null), 150)}
      />
      <ul id={listId} role="listbox" className="mention-list" hidden={!open} aria-label="Friends to mention">
        {matches.map((f, i) => (
          <li
            key={f.username}
            id={`${listId}-${i}`}
            role="option"
            aria-selected={i === active}
            className={i === active ? "active" : undefined}
            onMouseDown={(e) => { e.preventDefault(); pick(f); }}
          >
            <strong>@{f.username}</strong>
            {f.display_name && <span className="muted"> {f.display_name}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
