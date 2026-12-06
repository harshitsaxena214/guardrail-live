"use client";

import { useEffect, useRef, type CSSProperties, type ElementType, type ReactNode } from "react";

/**
 * Landing-page text motion.
 * - <SplitWords>: each word rises out of a blur, staggered, when the element scrolls into view.
 * - <Reveal>: a block fades up when it scrolls into view.
 * Both only hide content once JS has run (the `js` class on <html>), and both are
 * switched off by prefers-reduced-motion in globals.css.
 */

function useInView<T extends HTMLElement>(once = true) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      el.dataset.shown = "";
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            el.dataset.shown = "";
            if (once) io.disconnect();
          }
        }
      },
      { rootMargin: "0px 0px -12% 0px", threshold: 0.15 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [once]);
  return ref;
}

export function SplitWords({
  text,
  as: Tag = "span",
  className = "",
  delay = 0,
  stagger = 70,
}: {
  text: string;
  as?: ElementType;
  className?: string;
  /** ms before the first word starts */
  delay?: number;
  /** ms between words */
  stagger?: number;
}) {
  const ref = useInView<HTMLElement>();
  const words = text.split(" ");
  return (
    <Tag ref={ref} className={`split ${className}`} aria-label={text}>
      {words.map((w, i) => (
        <span key={i} aria-hidden className="split-mask">
          <span className="w" style={{ "--d": `${delay + i * stagger}ms` } as CSSProperties}>
            {w}
          </span>
          {i < words.length - 1 ? " " : null}
        </span>
      ))}
    </Tag>
  );
}

export function Reveal({
  children,
  as: Tag = "div",
  className = "",
  delay = 0,
}: {
  children: ReactNode;
  as?: ElementType;
  className?: string;
  delay?: number;
}) {
  const ref = useInView<HTMLElement>();
  return (
    <Tag ref={ref} className={`reveal ${className}`} style={{ "--d": `${delay}ms` } as CSSProperties}>
      {children}
    </Tag>
  );
}
