"use client";

import { Pause, Play } from "@/components/ui/icons";
import { useEffect, useRef, useState } from "react";
import { IconButton } from "@/components/ui/Button";
import { Chip, Segmented } from "@/components/ui/controls";
import { ExercisePlayer } from "@/lib/demo-player";
import { DEMO_BASE, type Demo, type DemoBody } from "@/lib/demos";

type Mistake = { id: string; label: string; region: string };
type Meta = Record<string, { muscles: { name: string; share: number }[]; mistakes: Mistake[] }>;

/** The working muscles take the training colour. */
const ACCENT = 0x5b7bff;
const BODY_KEY = "rephold:demo-body";

// One small file says which muscles and mistakes every clip has. Asked for once.
let metaRequest: Promise<Meta> | null = null;
const loadMeta = () =>
  (metaRequest ??= fetch(`${DEMO_BASE}/meta.json`)
    .then((r) => {
      if (!r.ok) throw new Error(String(r.status));
      return r.json() as Promise<Meta>;
    })
    .catch((error) => {
      metaRequest = null;
      throw error;
    }));

const savedBody = (): DemoBody => {
  try {
    return localStorage.getItem(BODY_KEY) === "female" ? "female" : "male";
  } catch {
    return "male";
  }
};

/**
 * Plays one clip: drag to turn the figure, pause it, slow it down, and see a common mistake
 * against the right form. It only draws while it is moving and on screen.
 */
export function DemoPlayer({ demo, name }: { demo: Demo; name: string }) {
  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const player = useRef<ExercisePlayer | null>(null);
  /** What the user asked for. The figure also stops by itself when it is off screen. */
  const wanted = useRef(true);
  const seen = useRef(true);

  const [status, setStatus] = useState<"loading" | "ready" | "failed" | "unsupported">("loading");
  const [attempt, setAttempt] = useState(0);
  const [body, setBody] = useState<DemoBody>(savedBody);
  const [playing, setPlaying] = useState(true);
  const [slow, setSlow] = useState(false);
  const [mistakes, setMistakes] = useState<Mistake[]>([]);
  const [mistake, setMistake] = useState<Mistake | null>(null);
  const [wrong, setWrong] = useState(true);

  const sync = () => {
    const p = player.current;
    if (!p) return;
    if (wanted.current && seen.current && !document.hidden) p.play();
    else p.pause();
  };

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    let made: ExercisePlayer;
    try {
      made = new ExercisePlayer(el, { data: DEMO_BASE, accent: ACCENT, zoom: false });
    } catch {
      // No WebGL on this device or browser.
      queueMicrotask(() => setStatus("unsupported"));
      return;
    }
    // A sideways drag turns the figure; an up or down swipe still scrolls the page.
    el.style.touchAction = "pan-y";
    player.current = made;

    const watcher = new IntersectionObserver(([entry]) => {
      seen.current = entry.isIntersecting;
      sync();
    });
    if (frame.current) watcher.observe(frame.current);
    document.addEventListener("visibilitychange", sync);
    return () => {
      watcher.disconnect();
      document.removeEventListener("visibilitychange", sync);
      player.current = null;
      made.dispose();
    };
  }, []);

  useEffect(() => {
    const p = player.current;
    if (!p) return;
    let live = true;
    loadMeta()
      .then(async (meta) => {
        const info = meta[demo.id];
        const shown = await p.load(demo.id, body, info?.muscles.map((m) => m.share) ?? []);
        // False when a newer request took over.
        if (!live || !shown) return;
        if (matchMedia("(prefers-reduced-motion: reduce)").matches) wanted.current = false;
        setMistakes(info?.mistakes ?? []);
        setMistake(null);
        setWrong(true);
        setPlaying(wanted.current);
        setStatus("ready");
        sync();
      })
      .catch((error: unknown) => {
        if (live && !(error instanceof DOMException && error.name === "AbortError")) setStatus("failed");
      });
    return () => {
      live = false;
    };
  }, [demo.id, body, attempt]);

  const toggle = () => {
    wanted.current = !wanted.current;
    setPlaying(wanted.current);
    sync();
  };

  const setSpeed = (next: boolean) => {
    setSlow(next);
    if (player.current) player.current.speed = next ? 0.4 : 1;
  };

  const switchBody = (next: DemoBody) => {
    if (next === body) return;
    try {
      localStorage.setItem(BODY_KEY, next);
    } catch {
      // Private mode: the choice lasts for this visit only.
    }
    setStatus("loading");
    setBody(next);
  };

  const show = (next: Mistake | null, asWrong = true) => {
    setMistake(next);
    setWrong(asWrong);
    player.current?.compare(next, asWrong);
  };

  if (status === "unsupported") {
    return <p className="px-2 py-3 text-callout text-ink-2">This device can&rsquo;t show 3D demos.</p>;
  }

  const ready = status === "ready";
  return (
    <div>
      <div ref={frame} className="relative h-[260px] overflow-hidden rounded-[14px]">
        <canvas
          ref={canvas}
          role="img"
          aria-label={`${name}: a 3D figure doing the exercise. Drag to turn it.`}
          className="block size-full cursor-grab transition-opacity duration-300 active:cursor-grabbing motion-reduce:transition-none"
          style={{ opacity: ready ? 1 : 0 }}
        />
        {status === "loading" ? (
          <div
            role="status"
            aria-label="Loading demo"
            className="absolute inset-0 animate-pulse bg-fill motion-reduce:animate-none"
          />
        ) : null}
        {status === "failed" ? (
          <div className="absolute inset-0 grid place-items-center px-6 text-center">
            <div>
              <p className="text-callout text-ink-2">The demo didn&rsquo;t load.</p>
              <button
                type="button"
                className="pressable min-h-11 px-3 text-callout font-semibold text-ink underline underline-offset-4"
                onClick={() => {
                  setStatus("loading");
                  setAttempt((n) => n + 1);
                }}
              >
                Try again
              </button>
            </div>
          </div>
        ) : null}
      </div>

      <div className="flex items-center gap-2 px-1 pt-2">
        <IconButton label={playing ? "Pause demo" : "Play demo"} onClick={toggle} disabled={!ready}>
          {playing ? <Pause className="size-5" aria-hidden="true" /> : <Play className="size-5" aria-hidden="true" />}
        </IconButton>
        <Chip selected={slow} onClick={() => setSpeed(!slow)} disabled={!ready}>
          Slow
        </Chip>
        <div className="ml-auto w-[152px]">
          <Segmented
            label="Body shown"
            value={body}
            onChange={switchBody}
            options={[
              { value: "male", label: "Male" },
              { value: "female", label: "Female" },
            ]}
          />
        </div>
      </div>

      {demo.note ? <p className="px-2 pt-2 text-caption text-ink-3">{demo.note}.</p> : null}

      {!ready && status !== "failed" ? (
        // Room for the mistakes, so the page below doesn't move when they arrive.
        <div className="h-[88px]" aria-hidden="true" />
      ) : null}
      {ready && mistakes.length > 0 ? (
        <div className="pt-3">
          <p className="px-2 pb-2 text-caption font-semibold text-ink-3">Common mistakes</p>
          <div className="-mx-2 flex gap-2 overflow-x-auto px-3 pb-1 [scrollbar-width:none]" role="group" aria-label="Common mistakes">
            {mistakes.map((m) => (
              <Chip key={m.id} selected={mistake?.id === m.id} onClick={() => show(mistake?.id === m.id ? null : m)}>
                {m.label}
              </Chip>
            ))}
          </div>
          {mistake ? (
            <div className="px-1 pt-2">
              <Segmented
                label="Form shown"
                value={wrong ? "wrong" : "right"}
                onChange={(v) => show(mistake, v === "wrong")}
                options={[
                  { value: "wrong", label: "The mistake" },
                  { value: "right", label: "Done right" },
                ]}
              />
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
