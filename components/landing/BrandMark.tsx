/** Round mark: a shield cut by the red scanner line. */
export function BrandMark({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <circle cx="16" cy="16" r="16" fill="#fff" />
      <path d="M16 7.2 9.4 9.7v5.6c0 4.3 2.8 7.9 6.6 9.5 3.8-1.6 6.6-5.2 6.6-9.5V9.7L16 7.2Z" fill="#000" />
      <rect x="6.5" y="15.2" width="19" height="1.6" rx="0.8" fill="#ff3b47" />
    </svg>
  );
}
