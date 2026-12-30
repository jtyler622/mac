import type { MethodKey } from "@/lib/consumption";

/** Small line drawings for "Select your consumption method". */
const paths: Record<MethodKey, React.ReactNode> = {
  bowl: (<><path d="M20 7h9M21.5 7v15.5C16 24.5 13 28.5 13 33a11.5 8.5 0 0 0 23 0c0-4.500-3-8.500-8.500-10.500V7" /><path className="fill" d="M15 33.500h19.500a10 6 0 0 1-19.500 0Z" /><path d="M14.500 28 8.500 21.500M5.500 22.500l5.500-4.500" /></>),
  pipe: (<><path className="fill" d="M29 19.500h12c0 4.500-1.500 6.500-3 8Z" /><path d="M28.500 19h13c0 9-4.500 13-10.500 13-4.500 0-6-1-9.500-2.500L6 24.500c-2-.7-1.500-3.500.8-3.200L22 23.500c4 .5 6.500-1 6.500-4.500Z" /><path d="M35 14c-2-2 2-3.500 0-6" /></>),
  roll: (<><path d="m6 35 26-17.500 4 6L8.500 38Z" /><path className="fill" d="m32 17.500 5-2.500 2 3.500-3 5Z" /><path d="m12.500 30.800 2.700 4" /><path d="M41 13c-2.500-2 1.500-4 0-7" /></>),
  dab: (<><path d="M14 24h14l5 14H9Z" /><path className="fill" d="M12 31h18l2.500 7h-23Z" /><path d="M18 24V8M24 24V8M16 8h10M30 29l7-7M33 18h9v4h-9Z" /></>),
  edible: (<><path d="M10 38V21a3 3 0 0 1 3-3h22a3 3 0 0 1 3 3v17a2 2 0 0 1-2 2H12a2 2 0 0 1-2-2Z" transform="rotate(-6 24 28)" /><path className="fill" d="M12 30h24v8H14Z" transform="rotate(-6 24 28)" /><path d="M18 24.500v.1M25 23.500v.1M31 25v.1M36 8v6M33 11h6" /></>),
  vape: (<><rect x="19" y="17" width="10" height="24" rx="3" /><path className="fill" d="M20.500 24h7v7h-7Z" /><path d="M21.500 17v-6h5v6M24 36v.1M33 12c3-2-1-4 2-6" /></>),
  unsure: (<><path d="M14 36a8 8 0 0 1-.500-16A11 11 0 0 1 34 17a9.500 9.500 0 0 1 0 19Z" /><path d="M20.500 21.500c0-4.500 7-4.500 7 0 0 3-3.500 3-3.500 5.500M24 31v.1" /></>),
};
export default function MethodIcon({ method }: { method: MethodKey }) {
  return <svg className="pc-icon" viewBox="0 0 48 48" aria-hidden="true">{paths[method]}</svg>;
}
