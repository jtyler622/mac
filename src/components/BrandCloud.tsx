/** The Let's Sesh name inside a white cloud, with the site icon's outline and puffs stacked tall like a storm cloud. Goes inside a .brand element. */
export default function BrandCloud({ text = "Let's Sesh" }: { text?: string }) {
  const puffs = (
    <>
      <circle cx="18" cy="43" r="15" />
      <circle cx="33" cy="28.5" r="13.5" />
      <circle cx="56" cy="19" r="16" />
      <circle cx="78" cy="22.5" r="12.5" />
      <circle cx="97" cy="32" r="12.5" />
      <circle cx="113" cy="43.5" r="14.5" />
      <path d="M18 30h95v28H18zM40 18h38v20H40z" />
    </>
  );
  return (
    <span className="brand-cloud">
      <svg viewBox="0 0 131 61" aria-hidden="true" focusable="false">
        <g className="brand-cloud-line">{puffs}</g>
        <g fill="#fff">{puffs}</g>
      </svg>
      <span>{text}</span>
    </span>
  );
}
