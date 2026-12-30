"use client";

import { useEffect, useState, type ComponentType } from "react";
import { cn } from "@/lib/cn";
import { demoFor, type Demo } from "@/lib/demos";

type Player = ComponentType<{ demo: Demo; name: string }>;

/**
 * The moving 3D figure for one exercise. Nothing at all for an exercise without a demo.
 * On a page it is a card; inside a sheet it sits flat, like the blocks around it.
 *
 * The player and three.js are a separate download, fetched the first time a demo is on
 * screen, so no other part of the app carries them. With no signal and no kept copy, the
 * demo is simply left out: the history below it is what matters mid-workout.
 */
export function ExerciseDemo({ name, inSheet = false }: { name: string; inSheet?: boolean }) {
  const demo = demoFor(name);
  const has = Boolean(demo);
  const [Player, setPlayer] = useState<Player | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!has) return;
    let live = true;
    // The sheet or page slides in first. Starting the 3D scene mid-slide would make it stutter.
    const timer = window.setTimeout(() => {
      import("./DemoPlayer").then(
        (m) => live && setPlayer(() => m.DemoPlayer),
        () => live && setFailed(true),
      );
    }, 380);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [has]);

  if (!demo || failed) return null;
  return (
    <section
      aria-label={`How to do ${name}`}
      className={cn("p-2", inSheet ? "rounded-tile border border-line bg-fill" : "material")}
    >
      {Player ? (
        <Player key={demo.id} demo={demo} name={name} />
      ) : (
        // Held at the player's size so nothing below moves when it arrives.
        <div className="h-[400px] animate-pulse rounded-[14px] bg-fill motion-reduce:animate-none" aria-hidden="true" />
      )}
    </section>
  );
}
