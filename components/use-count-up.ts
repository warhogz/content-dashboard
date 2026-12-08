"use client";

import { useEffect, useRef, useState } from "react";

/** Animates a number from its previous value (0 on first show) to `value`. */
export function useCountUp(value: number, { duration = 900, delay = 300 }: { duration?: number; delay?: number } = {}) {
  // Starts at the real value (server HTML is never "0"), then counts up from 0 once on the client.
  const [shown, setShown] = useState(value);
  const from = useRef(0);
  const first = useRef(true);

  useEffect(() => {
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setShown(value);
      from.current = value;
      return;
    }
    const start = from.current;
    let frame = 0;
    let t0 = 0;
    const step = (t: number) => {
      if (!t0) t0 = t;
      const p = Math.min(1, (t - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setShown(Math.round(start + (value - start) * eased));
      if (p < 1) frame = requestAnimationFrame(step);
      else from.current = value;
    };
    const wait = first.current ? delay : 0;
    const timer = window.setTimeout(() => (frame = requestAnimationFrame(step)), wait);
    // Safety net: if the tab is in the background (no animation frames), still land on the real number.
    const settle = window.setTimeout(() => {
      cancelAnimationFrame(frame);
      setShown(value);
      from.current = value;
    }, wait + duration + 400);
    first.current = false;
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(settle);
      cancelAnimationFrame(frame);
      from.current = value;
    };
  }, [value, duration, delay]);

  return shown;
}
