"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import "./mason-jar.css";

// Soft colors for the little clouds: the same feeling always gets the same one, and the common ones all differ.
const TINTS: Record<string, string> = {
  Happy: "#ffe08a", Relax: "#a9d8c2", Sleepy: "#b9b3ec", Creative: "#f3b9d4", Hungry: "#f9b98c", Calming: "#a8cdee", Energetic: "#ffc56b",
  Euphoric: "#e3b5ee", Focused: "#9fd3d6", Giggly: "#ffc2c7", Uplifted: "#d5dd93", Aroused: "#f2a3a3", Sedative: "#9fa9dd", Grounding: "#d4bd9a",
};
const tint = (feeling: string) => TINTS[feeling] ?? "#dfe7ea";
const PUFF = { w: 36, h: 22, rows: 3 };

/**
 * An open mason jar, no lid (JT, 2027-01-02), drawn in ink around whatever is inside it. Our own drawing: JT's two
 * reference pictures are stock art. It redraws itself for the box's real size, so the glass never stretches.
 * clouds: one little cloud lands in the jar for every check-in, in that day's feeling.
 */
export default function MasonJar({ clouds = [], children }: { clouds?: string[]; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [{ w, h }, setSize] = useState({ w: 360, h: 460 });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const size = { w: el.offsetWidth, h: el.offsetHeight };
      if (size.w > 200) setSize((old) => (old.w === size.w && old.h === size.h ? old : size));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const perRow = Math.max(4, Math.floor((w - 84) / PUFF.w));
  const shown = clouds.slice(-perRow * PUFF.rows);
  const rows = Math.ceil(shown.length / perRow);

  const c = w / 2;
  const mw = Math.min(w * 0.36, 150); // half the mouth
  const ry = mw * 0.115;
  const rim = 8 + ry;
  const neck = rim + 44;
  const [l, r] = [7, w - 7];
  const base = h - 8;
  const side = neck + 66;
  const glass = `M${c - mw + 7} ${neck}C${c - mw + 4} ${neck + 26} ${l} ${neck + 24} ${l} ${side}V${base - 50}C${l} ${base - 8} ${l + 26} ${base} ${l + 74} ${base}H${r - 74}C${r - 26} ${base} ${r} ${base - 8} ${r} ${base - 50}V${side}C${r} ${neck + 24} ${c + mw - 4} ${neck + 26} ${c + mw - 7} ${neck}`;
  const band = (y: number, x: number) => `M${c - x} ${y}Q${c} ${y + ry * 2} ${c + x} ${y}`;
  const hatch = (x: number, from: number, count: number, lean: number) =>
    Array.from({ length: count }, (_, i) => `M${x} ${from + i * 8}l${lean} ${5 + (i % 3)}`).join("");

  return (
    <div ref={ref} className="mason-jar" style={{ paddingBottom: 48 + rows * PUFF.h }}>
      <svg viewBox={`0 0 ${w} ${h}`} aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id="jar-glass" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="#dbe9ee" /><stop offset="0.14" stopColor="#fbfdfd" /><stop offset="0.86" stopColor="#fbfdfd" /><stop offset="1" stopColor="#d3e3ea" />
          </linearGradient>
        </defs>
        <path d={`${glass}Z`} fill="url(#jar-glass)" />
        <path d={`M${c - mw} ${rim}V${neck - 13}L${c - mw + 7} ${neck + 1}Q${c} ${neck + ry * 2} ${c + mw - 7} ${neck + 1}L${c + mw} ${neck - 13}V${rim}Z`} fill="#f2f8fa" />
        {/* the far side of the bottom */}
        <ellipse cx={c} cy={base - 19} rx={w / 2 - 34} ry="12" fill="#e7f0f3" stroke="#2f2b18" strokeWidth="1.6" strokeDasharray={`${w * 0.3} 12 26 9`} />
        {shown.map((feeling, i) => {
          const row = Math.floor(i / perRow);
          const x = 42 + (i % perRow) * PUFF.w + (row % 2 ? 9 : 0) + ((i * 7) % 5) - 2;
          const y = base - 20 - row * PUFF.h - ((i * 5) % 4);
          return <path key={i} transform={`translate(${x} ${y})`} d="M5 0A6 6 0 0 1 5 -11A8 8 0 0 1 19 -15A7 7 0 0 1 29 -9A5 5 0 0 1 28 0Z" fill={tint(feeling)} stroke="#2f2b18" strokeWidth="1.5" strokeLinejoin="round" />;
        })}
        <g fill="none" stroke="#2f2b18" strokeLinecap="round" strokeLinejoin="round">
          <path d={glass} strokeWidth="4" />
          {/* the thickness of the glass */}
          <path d={`M${l + 9} ${side + 14}V${base - 54}C${l + 9} ${base - 24} ${l + 22} ${base - 12} ${l + 62} ${base - 9}`} strokeWidth="1.8" strokeDasharray={`${h * 0.28} 8 34 10`} />
          <path d={`M${r - 9} ${side + 30}V${base - 60}`} strokeWidth="1.8" strokeDasharray={`${h * 0.2} 10 52 8`} />
          <path d={hatch(l + 1, side + 8, 9, 7) + hatch(l + 1, base - 120, 7, 7) + hatch(r - 8, side + 46, 8, 7) + hatch(r - 8, base - 104, 5, 7)} strokeWidth="1.6" />
          <path d={`M${l + 74} ${base - 7}h${w * 0.16}M${c + 8} ${base - 6}h${w * 0.12}`} strokeWidth="1.8" />
          {/* light on the shoulder */}
          <path d={`M${l + 18} ${side - 2}C${l + 22} ${side - 20} ${l + 34} ${side - 30} ${l + 50} ${side - 36}`} strokeWidth="2.6" />
          <path d={`M${r - 20} ${side}C${r - 24} ${side - 18} ${r - 34} ${side - 26} ${r - 46} ${side - 32}`} strokeWidth="2.2" />
          {/* the threads, then the open mouth */}
          <path d={`M${c - mw} ${rim}V${rim + 10}q-5 5 0 10q-5 5 2 11l5 ${neck - rim - 31}M${c + mw} ${rim}V${rim + 10}q5 5 0 10q5 5 -2 11l-5 ${neck - rim - 31}`} strokeWidth="3.4" />
          <path d={band(rim + 10, mw)} strokeWidth="2.2" />
          <path d={band(rim + 20, mw)} strokeWidth="2.8" />
          <path d={band(rim + 31, mw - 2)} strokeWidth="2" strokeDasharray={`${mw * 0.9} 9 ${mw * 0.4} 7`} />
          <path d={`M${c - mw + 9} ${rim + 13}l3 7m6 -5l3 7m6 -5l3 7m6 -5l2 6M${c + mw - 12} ${rim + 24}l-3 7m-6 -5l-3 7m-6 -5l-2 6`} strokeWidth="1.6" />
        </g>
        <ellipse cx={c} cy={rim} rx={mw} ry={ry} fill="#fbfdfd" stroke="#2f2b18" strokeWidth="3.4" />
        <ellipse cx={c} cy={rim + 1} rx={mw - 10} ry={ry - 4.5} fill="#dde9ee" stroke="#2f2b18" strokeWidth="2" />
      </svg>
      <div className="jar-in">{children}</div>
    </div>
  );
}
