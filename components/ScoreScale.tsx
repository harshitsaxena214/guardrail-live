"use client";

import { useEffect, useState } from "react";

/**
 * The one bold element: a 0-100 security scale. The Before marker lands when the
 * Judge finishes; the After marker slides out from it once re-testing proves the fix.
 */
export default function ScoreScale({ before, after }: { before?: number; after?: number }) {
  const hasAfter = before != null && after != null;
  // Start the After marker on top of Before, then let it travel.
  const [afterPos, setAfterPos] = useState<number | null>(null);
  useEffect(() => {
    if (!hasAfter) {
      setAfterPos(null);
      return;
    }
    setAfterPos(before!);
    const t = setTimeout(() => setAfterPos(after!), 60);
    return () => clearTimeout(t);
  }, [hasAfter, before, after]);
  const travel = afterPos ?? before ?? 0;

  return (
    <div className="flex items-end gap-7" aria-label="Security score">
      <Readout label="Before patch" value={before} tone="text-exploit" />
      <div className="relative hidden h-[42px] w-[300px] sm:block xl:w-[360px]">
        {/* track */}
        <div className="absolute inset-x-0 top-[17px] h-[6px] rounded-full bg-gradient-to-r from-exploit/40 via-medium/30 to-held/40" />
        {/* ticks */}
        {[0, 25, 50, 75, 100].map((t) => (
          <div key={t} className="absolute top-[27px] -translate-x-1/2 text-xs text-mist" style={{ left: `${t}%` }}>
            {t}
          </div>
        ))}
        {/* travel line */}
        {hasAfter && before != null ? (
          <div
            className="absolute top-[19px] h-[2px] bg-ink/60 transition-all duration-[1200ms] ease-out"
            style={{ left: `${Math.min(before, travel)}%`, width: `${Math.abs(travel - before)}%` }}
          />
        ) : null}
        {before != null ? <Marker pos={before} color="#FF636B" /> : null}
        {hasAfter ? <Marker pos={travel} color="#52D18C" animate /> : null}
      </div>
      <Readout label="After patch" value={after} tone="text-held" />
    </div>
  );
}

function Marker({ pos, color, animate }: { pos: number; color: string; animate?: boolean }) {
  return (
    <div
      className={`absolute top-[11px] h-[18px] w-[4px] -translate-x-1/2 rounded-[2px] ${animate ? "transition-[left] duration-[1200ms] ease-out" : ""}`}
      style={{ left: `${pos}%`, background: color, boxShadow: "0 0 0 2px #0A0A0B" }}
    />
  );
}

function Readout({ label, value, tone }: { label: string; value?: number; tone: string }) {
  return (
    <div className="leading-none">
      <div className={`font-display text-[44px] italic leading-none tracking-[-0.01em] ${value == null ? "text-rule" : tone}`} style={{ fontVariantNumeric: "tabular-nums" }}>
        {value ?? "\u2013"}
      </div>
      <div className="mt-1.5 text-xs text-graphite">{label}</div>
    </div>
  );
}
