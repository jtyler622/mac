"use client";

import { useId, useRef, useState, type ReactNode } from "react";

export type ChipOption = { key: string; label: string; color?: string };

/**
 * A box of removable chips (like "MYRCENE ×") with a dropdown to add more.
 * Type to search the list; with allowFree, anything typed can be added with Enter.
 * Only what's picked is shown, so long lists stay collapsed.
 */
export default function ChipBox({
  label,
  selected,
  options,
  onAdd,
  onRemove,
  max,
  allowFree = false,
  placeholder,
  renderExtra,
}: {
  label: string;
  selected: ChipOption[];
  options: ChipOption[];
  onAdd: (key: string) => void;
  onRemove: (key: string) => void;
  max: number;
  allowFree?: boolean;
  placeholder: string;
  /** Extra controls inside a chip, e.g. a percentage box. */
  renderExtra?: (key: string) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const full = selected.length >= max;
  const q = text.trim().toLowerCase();
  const taken = new Set(selected.map((s) => s.key.toLowerCase()));
  const shown = options.filter((o) => !taken.has(o.key.toLowerCase()) && (!q || o.label.toLowerCase().includes(q)));

  function add(key: string) {
    if (full) return;
    onAdd(key);
    setText("");
    input.current?.focus();
  }

  return (
    <div className={`chipbox ${open ? "open" : ""}`}>
      <div className="chipbox-field" onClick={() => input.current?.focus()}>
        {selected.map((s) => (
          <span key={s.key} className="chipbox-chip" style={s.color ? ({ "--dot": s.color } as React.CSSProperties) : undefined}>
            {s.color && <span className="dot" aria-hidden="true" />}
            {s.label}
            {renderExtra?.(s.key)}
            <button type="button" onClick={() => onRemove(s.key)} aria-label={`Remove ${s.label}`}>×</button>
          </span>
        ))}
        {!full && (
          <input
            ref={input}
            className="chipbox-input"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 150)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || (allowFree && e.key === ",")) {
                e.preventDefault();
                const exact = shown.find((o) => o.label.toLowerCase() === q);
                if (exact) add(exact.key);
                else if (allowFree && q) add(text.trim().replace(/,$/, ""));
                else if (shown[0] && q) add(shown[0].key);
              } else if (e.key === "Backspace" && !text && selected.length > 0) {
                onRemove(selected[selected.length - 1].key);
              } else if (e.key === "Escape") {
                setOpen(false);
              }
            }}
            placeholder={selected.length === 0 ? placeholder : ""}
            aria-label={`Add ${label.toLowerCase()}`}
            role="combobox"
            aria-expanded={open && shown.length > 0}
            aria-controls={listId}
            aria-autocomplete="list"
          />
        )}
        <button
          type="button"
          className="chipbox-toggle"
          aria-label={open ? `Close ${label.toLowerCase()} list` : `Add ${label.toLowerCase()}`}
          aria-expanded={open}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            setOpen(!open);
            if (!open) input.current?.focus();
          }}
          hidden={full}
        >
          <span aria-hidden="true">{open ? "×" : "+"}</span>
        </button>
      </div>
      {open && !full && (shown.length > 0 || (allowFree && q)) && (
        <ul className="chipbox-list" id={listId} role="listbox">
          {shown.slice(0, 40).map((o) => (
            <li key={o.key} role="option" aria-selected={false}>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => add(o.key)}>
                {o.color && <span className="dot" style={{ background: o.color }} aria-hidden="true" />}
                {o.label}
              </button>
            </li>
          ))}
          {allowFree && q && !shown.some((o) => o.label.toLowerCase() === q) && (
            <li role="option" aria-selected={false}>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => add(text.trim())}>
                + Add “{text.trim()}”
              </button>
            </li>
          )}
        </ul>
      )}
      <p className="count">{selected.length} of {max}</p>
    </div>
  );
}
