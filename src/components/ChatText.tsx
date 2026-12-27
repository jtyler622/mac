import { Fragment, type ReactNode } from "react";
import Link from "next/link";

// **bold** and [links](/page). Only pages on this site become links, whatever the AI writes.
const INLINE = /\*\*([^*\n]+)\*\*|\[([^\]\n]+)\]\((\/(?!\/)[\w\-/%#?=&]*)\)/g;

function inline(text: string, onNavigate: () => void): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(INLINE)) {
    out.push(text.slice(last, m.index));
    out.push(m[1] ? <strong key={m.index}>{m[1]}</strong> : <Link key={m.index} href={m[3]} onClick={onNavigate}>{m[2]}</Link>);
    last = m.index + m[0].length;
  }
  out.push(text.slice(last));
  return out;
}

/** Shows the chatbot's answer: paragraphs, "- " lists, bold and links to our own pages. Never raw HTML. */
export default function ChatText({ text, onNavigate }: { text: string; onNavigate: () => void }) {
  const blocks: { list: boolean; lines: string[] }[] = [];
  for (const line of text.split("\n")) {
    const item = /^\s*[-*•]\s+(.*)$/.exec(line);
    const prev = blocks.at(-1);
    if (item) {
      if (prev?.list) prev.lines.push(item[1]);
      else blocks.push({ list: true, lines: [item[1]] });
    } else if (line.trim()) {
      blocks.push({ list: false, lines: [line] });
    }
  }
  return (
    <>
      {blocks.map((b, i) =>
        b.list ? (
          <ul key={i}>{b.lines.map((l, j) => <li key={j}>{inline(l, onNavigate)}</li>)}</ul>
        ) : (
          <p key={i}>{b.lines.map((l, j) => <Fragment key={j}>{inline(l, onNavigate)}</Fragment>)}</p>
        ),
      )}
    </>
  );
}
