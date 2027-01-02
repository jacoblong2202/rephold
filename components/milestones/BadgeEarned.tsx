"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import type { Badge } from "@/lib/badges";
import { haptic } from "@/lib/haptics";

const EASE = [0.22, 1, 0.36, 1] as const;
/** When the spinning badge lands face on, and everything goes off around it. */
const LAND_AT = 0.75;
const SIZE = 196;
const GOLD = "#ffd27a";

/** Sparks thrown out in a full ring as it lands: short streaks that point the way they fly. */
const SPARKS = Array.from({ length: 28 }, (_, i) => {
  const angle = (i / 28) * Math.PI * 2 + (i % 2) * 0.11;
  const reach = 150 + ((i * 53) % 90);
  return {
    x: Math.cos(angle) * reach,
    y: Math.sin(angle) * reach,
    turn: (angle * 180) / Math.PI,
    long: 10 + ((i * 7) % 12),
    time: 0.8 + (i % 5) * 0.09,
    warm: i % 3 === 0,
  };
});
/** Stars that twinkle around it afterwards: where, how big, how late, how long. */
const STARS = [
  { x: -118, y: -96, size: 18, wait: 0.0, time: 2.2 },
  { x: 124, y: -70, size: 12, wait: 0.5, time: 1.9 },
  { x: -136, y: 28, size: 10, wait: 0.9, time: 2.4 },
  { x: 112, y: 84, size: 16, wait: 0.3, time: 2.1 },
  { x: -70, y: 124, size: 9, wait: 1.2, time: 2.6 },
  { x: 48, y: -138, size: 10, wait: 0.7, time: 2.0 },
  { x: 150, y: 10, size: 8, wait: 1.4, time: 2.3 },
  { x: -30, y: -150, size: 7, wait: 1.0, time: 2.5 },
];
const STAR = "M12 0c.9 6.6 4.5 10.2 12 12-7.5 1.8-11.100 5.4-12 12-.9-6.600-4.500-10.200-12-12C7.500 10.200 11.100 6.600 12 0z";

/** The moment a badge is earned: it spins in, lands, and the screen goes off around it. */
export function BadgeEarned({
  badge,
  more,
  onNext,
  onCloseAll,
}: {
  /** Null while there is nothing to celebrate. */
  badge: Badge | null;
  /** How many more are waiting behind this one. */
  more: number;
  onNext: () => void;
  onCloseAll: () => void;
}) {
  return (
    <AnimatePresence mode="wait">
      {badge ? <Moment key={badge.id} badge={badge} more={more} onNext={onNext} onCloseAll={onCloseAll} /> : null}
    </AnimatePresence>
  );
}

function Moment({ badge, more, onNext, onCloseAll }: { badge: Badge; more: number; onNext: () => void; onCloseAll: () => void }) {
  const reduce = useReducedMotion();
  const router = useRouter();
  const [landed, setLanded] = useState(Boolean(reduce));
  const art = `/badges/${badge.id}.png`;

  useEffect(() => {
    haptic("light");
    const land = setTimeout(() => {
      setLanded(true);
      haptic("success");
    }, LAND_AT * 1000);
    return () => clearTimeout(land);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onNext();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onNext]);

  const seeAll = () => {
    onCloseAll();
    router.push("/milestones");
  };
  const after = (delay: number) => (reduce ? 0 : LAND_AT + delay);

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={`Badge earned: ${badge.name}. ${badge.need}.`}
      className="fixed inset-0 z-[72] grid place-items-center overflow-hidden bg-base/90 backdrop-blur-xl"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25 }}
      onClick={onNext}
    >
      {/* Beams of light turning slowly behind the badge. */}
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-[38%] size-[760px] -translate-x-1/2 -translate-y-1/2"
        initial={{ opacity: 0, scale: 0.5 }}
        animate={{ opacity: landed ? 1 : 0, scale: landed ? 1 : 0.5 }}
        transition={{ duration: reduce ? 0 : 0.9, ease: EASE }}
      >
        <motion.div
          className="size-full rounded-full"
          style={{
            background: `repeating-conic-gradient(from 0deg, rgb(255 210 122 / 0.2) 0deg 7deg, transparent 7deg 20deg)`,
            maskImage: "radial-gradient(closest-side, black 18%, rgb(0 0 0 / 0.5) 45%, transparent 78%)",
            WebkitMaskImage: "radial-gradient(closest-side, black 18%, rgb(0 0 0 / 0.5) 45%, transparent 78%)",
          }}
          animate={reduce ? undefined : { rotate: 360 }}
          transition={{ duration: 36, ease: "linear", repeat: Infinity }}
        />
      </motion.div>

      {/* The glow it throws. */}
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-[38%] size-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{ background: "radial-gradient(closest-side, rgb(255 196 107 / 0.38), rgb(255 147 64 / 0.12) 55%, transparent)" }}
        initial={{ opacity: reduce ? 1 : 0.15, scale: reduce ? 1 : 0.5 }}
        animate={
          reduce ? { opacity: 1, scale: 1 } : landed ? { opacity: [0.75, 1, 0.8], scale: [0.95, 1.08, 1] } : { opacity: 0.15, scale: 0.5 }
        }
        transition={landed && !reduce ? { duration: 2.6, ease: "easeInOut", repeat: Infinity, repeatType: "mirror" } : { duration: 0.4 }}
      />

      <div className="relative flex w-full max-w-[430px] flex-col items-center px-8 text-center" style={{ marginTop: "-4dvh" }}>
        <div className="relative grid place-items-center" style={{ width: SIZE, height: SIZE, perspective: 900 }}>
          {/* Two rings going out as it lands. */}
          {!reduce && landed
            ? [0, 0.16].map((wait) => (
                <motion.span
                  key={wait}
                  aria-hidden="true"
                  className="absolute size-40 rounded-full border-2"
                  style={{ borderColor: GOLD }}
                  initial={{ scale: 0.5, opacity: 0.9 }}
                  animate={{ scale: 3.1, opacity: 0 }}
                  transition={{ duration: 1, delay: wait, ease: EASE }}
                />
              ))
            : null}

          {!reduce && landed
            ? SPARKS.map((s, i) => (
                <motion.span
                  key={i}
                  aria-hidden="true"
                  className="absolute rounded-full"
                  style={{
                    width: s.long,
                    height: 3,
                    rotate: s.turn,
                    background: s.warm ? "#ff9340" : GOLD,
                    boxShadow: "0 0 8px 1px rgb(255 196 107 / 0.8)",
                  }}
                  initial={{ x: s.x * 0.25, y: s.y * 0.25, opacity: 1, scaleX: 1.6 }}
                  animate={{ x: s.x, y: s.y, opacity: 0, scaleX: 0.3 }}
                  transition={{ duration: s.time, ease: EASE }}
                />
              ))
            : null}

          {!reduce && landed
            ? STARS.map((s, i) => (
                <motion.svg
                  key={i}
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  width={s.size}
                  height={s.size}
                  className="absolute"
                  style={{ x: s.x, y: s.y, filter: "drop-shadow(0 0 6px rgb(255 210 122 / 0.9))" }}
                  initial={{ scale: 0, opacity: 0, rotate: 0 }}
                  animate={{ scale: [0, 1, 0], opacity: [0, 1, 0], rotate: 90 }}
                  transition={{ duration: s.time, delay: 0.25 + s.wait, ease: "easeInOut", repeat: Infinity, repeatDelay: 0.6 }}
                >
                  <path d={STAR} fill="#fff3d1" />
                </motion.svg>
              ))
            : null}

          {/* The badge: flung up spinning like a coin, it lands face on and then hangs in the air. */}
          <motion.div
            className="relative"
            style={{ width: SIZE, height: SIZE, transformStyle: "preserve-3d" }}
            initial={reduce ? false : { scale: 0.15, rotateY: -900, y: 120, opacity: 0 }}
            animate={{ scale: 1, rotateY: 0, y: 0, opacity: 1 }}
            transition={{
              rotateY: { duration: LAND_AT + 0.35, ease: [0.1, 0.7, 0.2, 1] },
              scale: { type: "spring", stiffness: 170, damping: 11, mass: 0.9, delay: 0.05 },
              y: { type: "spring", stiffness: 150, damping: 13 },
              opacity: { duration: 0.2 },
            }}
          >
            <motion.div
              className="relative size-full"
              animate={reduce ? undefined : { y: [0, -7, 0], rotateZ: [0, 1.2, 0, -1.2, 0] }}
              transition={{ duration: 4.5, delay: LAND_AT + 0.6, ease: "easeInOut", repeat: Infinity }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- small fixed artwork, kept as it was drawn */}
              <img
                src={art}
                alt=""
                width={SIZE}
                height={SIZE}
                decoding="sync"
                draggable={false}
                className="size-full select-none"
                style={{ filter: "drop-shadow(0 18px 30px rgb(0 0 0 / 0.55)) drop-shadow(0 0 28px rgb(255 196 107 / 0.35))" }}
              />
              {/* A band of light that crosses the badge, cut to its shape. */}
              {!reduce ? (
                <span
                  aria-hidden="true"
                  className="absolute inset-0 overflow-hidden"
                  style={{ maskImage: `url(${art})`, WebkitMaskImage: `url(${art})`, maskSize: "100% 100%", WebkitMaskSize: "100% 100%" }}
                >
                  <motion.span
                    className="absolute inset-y-[-20%] left-0 w-[45%] mix-blend-screen"
                    style={{
                      background: "linear-gradient(100deg, transparent, rgb(255 255 255 / 0.75) 50%, transparent)",
                      skewX: -18,
                    }}
                    initial={{ x: "-140%" }}
                    animate={{ x: "340%" }}
                    transition={{ duration: 0.9, delay: LAND_AT + 0.15, ease: "easeInOut", repeat: Infinity, repeatDelay: 2.6 }}
                  />
                </span>
              ) : null}
            </motion.div>
          </motion.div>
        </div>

        <div className="mt-9 space-y-2">
          <motion.p
            className="text-caption font-bold uppercase tracking-[0.22em]"
            style={{ color: GOLD }}
            initial={reduce ? false : { opacity: 0, y: 10, letterSpacing: "0.5em" }}
            animate={{ opacity: 1, y: 0, letterSpacing: "0.22em" }}
            transition={{ duration: 0.6, delay: after(0.05), ease: EASE }}
          >
            Badge earned
          </motion.p>
          <motion.h2
            className="bg-gradient-to-b from-white via-[#fff0cf] to-[#ffc46b] bg-clip-text text-[2.5rem] font-bold leading-[1.1] tracking-tight text-transparent"
            initial={reduce ? false : { opacity: 0, y: 18, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: "spring", stiffness: 260, damping: 18, delay: after(0.15) }}
          >
            {badge.name}
          </motion.h2>
          <motion.p
            className="text-body text-ink-2"
            initial={reduce ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: after(0.3), ease: EASE }}
          >
            {badge.need}
          </motion.p>
        </div>

        <motion.div
          className="mt-10 flex w-full flex-col items-center gap-1"
          initial={reduce ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: after(0.55), ease: EASE }}
          onClick={(e) => e.stopPropagation()}
        >
          <Button variant="primary" size="lg" className="w-full max-w-[280px]" onClick={onNext} autoFocus>
            {more > 0 ? `Next badge (${more} more)` : "Nice"}
          </Button>
          <Button variant="ghost" size="sm" onClick={seeAll}>
            See all badges
          </Button>
        </motion.div>
      </div>
    </motion.div>
  );
}
