/** JT's "+≡" sign for the list of strains to try: a plus next to three list lines. */
export default function ToTryIcon({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true" focusable="false">
      <path d="M2.5 12h8M6.5 8v8M14.5 7h7M14.5 12h7M14.5 17h7" />
    </svg>
  );
}
