import { useCallback, useEffect, useRef, useState } from "react";

/** How long the cards have to sit still before a swipe counts as over. */
const REST_MS = 140;

/**
 * A row of full-width pages swiped sideways. `at` follows the finger: it changes as the cards
 * pass half-way, for the dots and for whatever shows under the cards. `settled` changes only
 * once the swipe has come to rest. Taking something out of the layout under the cards while
 * they are still moving makes a phone drop the swipe part-way, so show the new thing on `at`
 * and keep the old one in place, unseen, until `settled` catches up. A swipe that does stop
 * between two pages is carried on to the nearer one.
 */
export function usePager() {
  const ref = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const [settled, setSettled] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touching = useRef(false);

  const rest = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const el = ref.current;
      if (!el || touching.current) return;
      const width = Math.max(el.clientWidth, 1);
      const page = Math.round(el.scrollLeft / width);
      if (Math.abs(el.scrollLeft - page * width) > 2) {
        const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        el.scrollTo({ left: page * width, behavior: calm ? "instant" : "smooth" });
      }
      setAt(page);
      setSettled(page);
    }, REST_MS);
  }, []);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const show = useCallback((next: number, smooth = true) => {
    const el = ref.current;
    setAt(next);
    setSettled(next);
    if (!el) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ left: next * el.clientWidth, behavior: smooth && !calm ? "smooth" : "instant" });
  }, []);

  const bind = {
    onScroll: () => {
      const el = ref.current;
      if (!el) return;
      setAt(Math.round(el.scrollLeft / Math.max(el.clientWidth, 1)));
      rest();
    },
    onTouchStart: () => {
      touching.current = true;
    },
    onTouchEnd: () => {
      touching.current = false;
      rest();
    },
    onTouchCancel: () => {
      touching.current = false;
      rest();
    },
  };

  return { ref, at, settled, show, bind };
}

/** The classes a pager and each of its pages need. */
export const PAGER = "no-scrollbar flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain";
export const PAGER_PAGE = "w-full shrink-0 snap-center [scroll-snap-stop:always]";
