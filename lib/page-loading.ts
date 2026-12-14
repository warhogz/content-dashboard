import { useEffect, useSyncExternalStore } from "react";

// How many page skeletons are on screen right now. The top bar reads it to show that a page is on its way.
let shown = 0;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** For a skeleton: while it is mounted the page counts as loading. */
export function useMarkLoading() {
  useEffect(() => {
    shown += 1;
    tell();
    return () => {
      shown -= 1;
      tell();
    };
  }, []);
}

export function usePageLoading() {
  return useSyncExternalStore(subscribe, () => shown > 0, () => false);
}
