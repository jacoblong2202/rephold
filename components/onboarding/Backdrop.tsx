"use client";

import { useReducedMotion } from "framer-motion";
import type { StaticImageData } from "next/image";
import { cn } from "@/lib/cn";
import type { StepId } from "@/lib/onboarding";
import bedroom from "./art/bedroom.jpg";
import fog from "./art/fog.jpg";
import gym from "./art/gym.jpg";
import hero from "./art/hero.jpg";
import path from "./art/path.jpg";
import summit from "./art/summit.jpg";
import turn from "./art/turn.jpg";

type Art = {
  image: StaticImageData;
  /** A short loop that plays over the still, unless motion is reduced. */
  clip?: string;
  /** `top` keeps the photo to the head of the page, for a screen whose words sit under it. */
  fit: "full" | "top";
  /** Shows the foot of the photo instead of its head, when that is where its subject stands. */
  foot?: boolean;
};

/** The photo behind each screen that has one. Every other screen sits on the plain base. */
export const ART: Partial<Record<StepId, Art>> = {
  welcome: { image: hero, clip: "/onboarding/hero-loop.mp4", fit: "full" },
  truth: { image: fog, fit: "full" },
  money: { image: gym, fit: "full" },
  nextYear: { image: bedroom, fit: "full" },
  turn: { image: turn, clip: "/onboarding/turn-loop.mp4", fit: "top" },
  day90: { image: summit, clip: "/onboarding/summit-loop.mp4", fit: "top", foot: true },
  paywall: { image: path, fit: "top" },
  dayOne: { image: hero, fit: "full" },
};

const SHADE = {
  full: "linear-gradient(180deg, rgb(7 9 13 / 0.6), rgb(7 9 13 / 0.38) 30%, rgb(7 9 13 / 0.86) 68%, var(--color-base) 96%)",
  top: "linear-gradient(180deg, rgb(7 9 13 / 0.5), rgb(7 9 13 / 0.08) 34%, rgb(7 9 13 / 0.7) 76%, var(--color-base) 99%)",
};

/**
 * The photos, fixed behind the steps. They fade between screens while the steps slide, so the
 * picture never moves with the words. All of them are decoration: every fact is in the text.
 */
export function Backdrop({ step }: { step: StepId }) {
  const reduced = useReducedMotion();
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-[1] mx-auto max-w-[430px] overflow-hidden">
      {(Object.entries(ART) as [StepId, Art][]).map(([id, art]) => {
        const on = id === step;
        return (
          <div
            key={id}
            className={cn(
              "absolute inset-x-0 top-0 bg-cover transition-opacity duration-700 ease-out-quint motion-reduce:transition-none",
              art.fit === "full" ? "h-full bg-center" : art.foot ? "h-[500px] bg-bottom" : "h-[540px] bg-top",
              on ? "opacity-100" : "opacity-0",
            )}
            style={{ backgroundImage: `url(${art.image.src})` }}
          >
            {on && art.clip && !reduced ? (
              <video
                className={cn("absolute inset-0 size-full object-cover", art.fit === "top" && (art.foot ? "object-bottom" : "object-top"))}
                src={art.clip}
                poster={art.image.src}
                autoPlay
                muted
                loop
                playsInline
                disablePictureInPicture
              />
            ) : null}
            <div className="absolute inset-0" style={{ background: SHADE[art.fit] }} />
          </div>
        );
      })}
    </div>
  );
}
