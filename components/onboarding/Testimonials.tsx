"use client";

import { useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import type { Testimonial } from "@/lib/testimonials";

/** Long enough to read one at an easy pace. */
const DWELL_MS = 4800;

/**
 * One quote at a time, sliding on by itself while it is on screen. The first touch hands it
 * over for good: nobody should have a quote pulled away mid-sentence. Still with reduced motion.
 */
export function Testimonials({ items }: { items: Testimonial[] }) {
  const reduced = useReducedMotion();
  const track = useRef<HTMLUListElement>(null);
  const [index, setIndex] = useState(0);
  const [held, setHeld] = useState(false);

  const show = (i: number) => {
    const list = track.current;
    const card = list?.children[i] as HTMLElement | undefined;
    const first = list?.children[0] as HTMLElement | undefined;
    if (!list || !card || !first) return;
    list.scrollTo({ left: card.offsetLeft - first.offsetLeft, behavior: reduced ? "auto" : "smooth" });
  };

  useEffect(() => {
    const list = track.current;
    if (!list || held || reduced || items.length < 2) return;
    let timer = 0;
    const seen = new IntersectionObserver(
      ([entry]) => {
        window.clearInterval(timer);
        if (!entry.isIntersecting) return;
        timer = window.setInterval(() => {
          const cards = Array.from(list.children) as HTMLElement[];
          const left = (i: number) => cards[i].offsetLeft - cards[0].offsetLeft;
          const now = nearest(
            cards.map((_, i) => left(i)),
            list.scrollLeft,
          );
          list.scrollTo({ left: left((now + 1) % cards.length), behavior: "smooth" });
        }, DWELL_MS);
      },
      // The prices float over the foot of the page, so a quote behind them is not on screen yet.
      { threshold: 0.9, rootMargin: "0px 0px -200px 0px" },
    );
    seen.observe(list);
    return () => {
      seen.disconnect();
      window.clearInterval(timer);
    };
  }, [held, reduced, items.length]);

  return (
    <div role="group" aria-roledescription="carousel" aria-label="What people say" onFocus={() => setHeld(true)}>
      <ul
        ref={track}
        tabIndex={0}
        onPointerDown={() => setHeld(true)}
        onWheel={() => setHeld(true)}
        onScroll={(e) => {
          const cards = Array.from(e.currentTarget.children) as HTMLElement[];
          setIndex(
            nearest(
              cards.map((c) => c.offsetLeft - cards[0].offsetLeft),
              e.currentTarget.scrollLeft,
            ),
          );
        }}
        className="-mx-5 flex snap-x snap-mandatory scroll-px-5 gap-3 overflow-x-auto px-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {items.map((t) => (
          <li
            key={t.name + t.quote}
            className="flex w-[86%] shrink-0 snap-start flex-col justify-between gap-5 rounded-card border border-line bg-raised p-5"
          >
            <blockquote className="text-pretty text-headline font-semibold">“{t.quote}”</blockquote>
            <div className="flex items-center gap-3">
              <span
                aria-hidden="true"
                className="grid size-10 shrink-0 place-items-center rounded-full bg-accent-dim text-body font-bold text-accent"
              >
                {t.name[0]}
              </span>
              <p className="min-w-0 flex-1">
                <span className="block text-callout font-semibold">{t.name}</span>
                <span className="block text-caption text-ink-2">{t.detail}</span>
              </p>
              {t.real ? null : (
                <span className="rounded-full border border-line-strong px-2.5 py-1 text-caption font-semibold text-ink-2">
                  Example
                </span>
              )}
            </div>
          </li>
        ))}
      </ul>

      <div className="flex justify-center pt-1">
        {items.map((t, i) => (
          <button
            key={t.name + t.quote}
            type="button"
            aria-label={`Quote ${i + 1} of ${items.length}`}
            aria-current={i === index || undefined}
            onClick={() => {
              setHeld(true);
              show(i);
            }}
            className="grid h-11 min-w-8 place-items-center px-1"
          >
            <span
              className={cn(
                "block h-1.5 rounded-full transition-[width,background-color] duration-300 motion-reduce:transition-none",
                i === index ? "w-5 bg-accent" : "w-1.5 bg-white/25",
              )}
            />
          </button>
        ))}
      </div>
    </div>
  );
}

/** Which of these positions is closest to where the strip has been scrolled to. */
const nearest = (lefts: number[], at: number) =>
  lefts.reduce((best, left, i) => (Math.abs(left - at) < Math.abs(lefts[best] - at) ? i : best), 0);
