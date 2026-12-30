/** Little cartoon clouds with moods, for the "We're Sorry!" page. All decoration: hide them from screen readers. */
type Puff = [x: number, y: number, r: number];
const SHAPES: Record<string, { puffs: Puff[]; base: string; face: [number, number]; size: number }> = {
  puffy: { puffs: [[26, 60, 20], [42, 36, 25], [70, 44, 18], [74, 60, 20]], base: "M26 40h48v40H26z", face: [50, 57], size: 1 },
  long: { puffs: [[18, 60, 15], [38, 48, 19], [64, 46, 21], [84, 60, 14]], base: "M18 48h66v26H18z", face: [51, 57], size: 0.9 },
  tall: { puffs: [[30, 66, 18], [30, 44, 17], [50, 28, 21], [70, 46, 17], [70, 66, 18]], base: "M30 34h40v50H30z", face: [50, 57], size: 1 },
  round: { puffs: [[36, 52, 27], [64, 52, 27], [50, 38, 22]], base: "M36 40h28v39H36z", face: [50, 56], size: 1.05 },
  bumpy: { puffs: [[16, 60, 13], [30, 45, 15], [50, 38, 18], [70, 45, 15], [84, 60, 13], [30, 65, 12], [50, 67, 13], [70, 65, 12]], base: "M18 48h64v22H18z", face: [50, 56], size: 0.9 },
  lopsided: { puffs: [[22, 62, 16], [44, 54, 20], [68, 40, 25], [80, 62, 16]], base: "M22 52h58v26H22z", face: [58, 56], size: 0.95 },
};

const dots = <><circle cx="-13" cy="-3" r="4" fill="#2f2b18" stroke="none" /><circle cx="13" cy="-3" r="4" fill="#2f2b18" stroke="none" /></>;
const squeezed = <path d="M-19-9l9 6-9 6M19-9l-9 6 9 6" />;
const blush = <><ellipse cx="-20" cy="6" rx="5" ry="3" fill="#f4a9a8" stroke="none" /><ellipse cx="20" cy="6" rx="5" ry="3" fill="#f4a9a8" stroke="none" /></>;
/** The "argh" mouth: a big open D on its side. */
const yell = <path d="M-9 14a9 9 0 0 1 18 0z" fill="#a8344e" />;
const FACES = {
  smile: <>{dots}{blush}<path d="M-6 6q6 6 12 0" /></>,
  /** >< with a yell */
  argh: <>{squeezed}{blush}{yell}</>,
  /** X X with a big frown */
  dx: <><path d="M-18-9l9 9m0-9l-9 9M9-9l9 9m0-9l-9 9" />{yell}</>,
  /** >< with a wobbly mouth and a sweat drop */
  frazzled: <>{squeezed}<path d="M-9 10q3-5 6 0t6 0 6 0" /><path d="M27-19q6 8 0 10-6-2 0-10z" fill="#8ec9ee" strokeWidth="2" /></>,
  /** Shut eyes, streaming tears */
  sob: <><path d="M-19-4q5 5 10 0M9-4q5 5 10 0" /><path d="M-14 2v11M14 2v11" stroke="#6fb7e6" strokeWidth="5" /><path d="M-5 11q5-6 10 0" /></>,
  /** Cross little eyebrows and puffed cheeks */
  pout: <><path d="M-20-12l10 4M20-12l-10 4" />{dots}{blush}<path d="M-5 9q5-5 10 0" /></>,
  uneasy: <>{dots}<path d="M-9 8l4.5-4 4.5 4 4.5-4 4.5 4" /></>,
  sad: <><path d="M-19-9l8-3M19-9l-8-3" />{dots}<path d="M-7 10q7-7 14 0" /></>,
};
export type CloudLook = { shape: keyof typeof SHAPES; face: keyof typeof FACES };

/** The drawing alone, 100 by 90, to place inside another svg. */
export function CloudDrawing({ shape, face }: CloudLook) {
  const { puffs, base, face: [x, y], size } = SHAPES[shape];
  const body = <>{puffs.map(([cx, cy, r]) => <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} />)}<path d={base} /></>;
  return (
    <>
      <g fill="#2f2b18" stroke="#2f2b18" strokeWidth="7" strokeLinejoin="round">{body}</g>
      <g fill="#fff">{body}</g>
      <g transform={`translate(${x} ${y}) scale(${size})`} fill="none" stroke="#2f2b18" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">{FACES[face]}</g>
    </>
  );
}

export default function ChibiCloud(look: CloudLook) {
  return <svg viewBox="-2 -2 104 94"><CloudDrawing {...look} /></svg>;
}
