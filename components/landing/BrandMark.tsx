import { useId } from "react";

/** Brand mark, same drawing as app/icon.svg: a shield on a black rounded square, cut by the red scanner line. */
export function BrandMark({ className = "h-8 w-8" }: { className?: string }) {
  // Unique ids so several marks on one page don't share gradients/filters.
  const uid = useId().replace(/:/g, "");
  const beam = `beam-${uid}`;
  const glow = `glow-${uid}`;
  return (
    <svg viewBox="0 0 512 512" className={className} aria-hidden>
      <defs>
        <linearGradient id={beam} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#ff1f2d" stopOpacity="0" />
          <stop offset="0.18" stopColor="#ff1f2d" />
          <stop offset="0.5" stopColor="#ff6b73" />
          <stop offset="0.82" stopColor="#ff1f2d" />
          <stop offset="1" stopColor="#ff1f2d" stopOpacity="0" />
        </linearGradient>
        <filter id={glow} x="-10%" y="-400%" width="120%" height="900%">
          <feGaussianBlur stdDeviation="7" />
        </filter>
      </defs>
      <rect width="512" height="512" rx="104" fill="#000" />
      <rect x="0.75" y="0.75" width="510.5" height="510.5" rx="103.5" fill="none" stroke="#fff" strokeOpacity="0.14" strokeWidth="1.5" />
      <path
        d="M256 104C214 134 172 151 127 160C127 290 170 365 256 409C342 365 385 290 385 160C340 151 298 134 256 104Z"
        fill="none"
        stroke="#fff"
        strokeWidth="36"
        strokeLinejoin="miter"
        strokeMiterlimit="8"
      />
      <rect x="30" y="243" width="452" height="22" rx="11" fill={`url(#${beam})`} opacity="0.8" filter={`url(#${glow})`} />
      <rect x="52" y="250.5" width="408" height="7" rx="3.5" fill={`url(#${beam})`} />
    </svg>
  );
}
