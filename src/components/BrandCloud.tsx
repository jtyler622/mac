/** The Let's Sesh name inside a white cloud, a wider take on the site icon (src/app/icon.svg): same puffs, outline and smile. Goes inside a .brand element. */
export default function BrandCloud({ text = "Let's Sesh" }: { text?: string }) {
  const puffs = (
    <>
      <circle cx="20" cy="39.5" r="17" />
      <circle cx="58" cy="26" r="23" />
      <circle cx="94" cy="32" r="17.5" />
      <circle cx="125" cy="39.5" r="17" />
      <path d="M20 31h105v25.5H20z" />
    </>
  );
  return (
    <span className="brand-cloud">
      <svg viewBox="0 0 145 60" aria-hidden="true" focusable="false">
        <g className="brand-cloud-line">{puffs}</g>
        <g fill="#fff">{puffs}</g>
        <circle cx="50" cy="19" r="2.9" />
        <circle cx="66" cy="19" r="2.9" />
        <path className="brand-cloud-smile" d="M52.5 25q5.5 5 11 0" />
      </svg>
      <span>{text}</span>
    </span>
  );
}
