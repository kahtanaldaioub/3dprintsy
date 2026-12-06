export function BrandSigil() {
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
        <path d="m10 31 18-21M12 10l18 21" strokeWidth="3" />
        <path d="m4 8 5-4 7 2 2 6-4 6-7-2-3-6Zm18 0 5-4 7 2 2 6-4 6-7-2-3-6Z" strokeWidth="1.7" />
        <path d="m6 11 5 1m16-1 5 1m-21 17 4 2m12-2 4-2" strokeWidth="1.3" />
      </g>
      <circle cx="20" cy="20" r="2" fill="currentColor" />
    </svg>
  );
}

export default function Brand({ onClick, footer = false, t }) {
  return (
    <button className={`store-brand${footer ? " footer-brand" : ""}`} onClick={onClick} aria-label="Kothar home">
      <span className="brand-symbol"><BrandSigil /></span>
      <span>KOTHAR<small>{t.brandSubtitle}</small></span>
    </button>
  );
}
