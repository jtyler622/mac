/** The Let's Sesh name inside a white cloud, drawn like the site icon (src/app/icon.svg). Goes inside a .brand element. */
export default function BrandCloud({ text = "Let's Sesh" }: { text?: string }) {
  const puffs = (
    <>
      <circle cx="21" cy="35.5" r="17" />
      <circle cx="56" cy="24" r="21" />
      <circle cx="93" cy="26" r="17" />
      <circle cx="124" cy="35.5" r="17" />
      <path d="M21 24h103v28.5H21z" />
    </>
  );
  return (
    <span className="brand-cloud">
      <svg viewBox="0 0 145 56" aria-hidden="true" focusable="false">
        <g className="brand-cloud-line">{puffs}</g>
        <g fill="#fff">{puffs}</g>
      </svg>
      <span>{text}</span>
    </span>
  );
}
