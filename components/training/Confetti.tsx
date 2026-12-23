"use client";

import { useEffect, useRef } from "react";

/**
 * One burst of paper. `pop` goes up from a point, `cannons` fires in from both bottom corners,
 * and `sparks` is a small burst of the record colour.
 */
export type Shot = { n: number; kind: "pop" | "cannons" | "sparks"; x?: number; y?: number };

type Piece = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  /** Which way it faces, and how fast it turns. */
  spin: number;
  turn: number;
  /** Where it is in its tumble: paper shows its edge as it falls. */
  flip: number;
  flipRate: number;
  sway: number;
  colour: string;
  round: boolean;
  age: number;
  life: number;
};

const GRAVITY = 1500;
const FALL_LIMIT = 340;
const rand = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];

function palette(only?: string): string[] {
  const css = getComputedStyle(document.documentElement);
  const read = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  const record = read("--color-record", "#ff9340");
  if (only === "record") return [record, "#ffc078", read("--color-cta", "#f2f1ec")];
  return [
    read("--color-train", "#8fa6f5"),
    read("--color-food", "#f0a55e"),
    read("--color-habit", "#6fd6c4"),
    read("--color-weight", "#e0699c"),
    read("--color-cta", "#f2f1ec"),
    record,
  ];
}

function piece(x: number, y: number, angle: number, speed: number, colours: string[], life: number): Piece {
  const round = Math.random() < 0.25;
  const w = rand(6, 11);
  return {
    x,
    y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    w,
    h: round ? w : rand(9, 16),
    spin: rand(0, Math.PI * 2),
    turn: rand(-7, 7),
    flip: rand(0, Math.PI * 2),
    flipRate: rand(5, 11),
    sway: rand(20, 60),
    colour: pick(colours),
    round,
    age: 0,
    life,
  };
}

function load(shot: Shot, width: number, height: number): Piece[] {
  const up = -Math.PI / 2;
  if (shot.kind === "sparks") {
    const colours = palette("record");
    return Array.from({ length: 34 }, () =>
      piece(shot.x ?? width / 2, shot.y ?? height / 3, rand(0, Math.PI * 2), rand(180, 620), colours, rand(0.9, 1.5)),
    );
  }
  const colours = palette();
  if (shot.kind === "pop") {
    return Array.from({ length: 56 }, () =>
      piece(shot.x ?? width / 2, shot.y ?? height / 4, up + rand(-1.15, 1.15), rand(320, 900), colours, rand(1.6, 2.6)),
    );
  }
  // Two cannons, low on each side, aimed up and across the screen.
  const side = (left: boolean) =>
    Array.from({ length: 110 }, () =>
      piece(
        left ? -12 : width + 12,
        height * rand(0.62, 0.8),
        up + (left ? 1 : -1) * rand(0.18, 0.75),
        rand(700, 1750),
        colours,
        rand(3.2, 5),
      ),
    );
  return [...side(true), ...side(false)];
}

/**
 * Paper over the whole screen, drawn on one canvas and gone when the last piece has fallen.
 * Each new `shot` adds to whatever is still in the air. It never takes a tap.
 */
export function Confetti({ shot }: { shot: Shot | null }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const pieces = useRef<Piece[]>([]);
  const frame = useRef(0);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !shot) return;
    const width = window.innerWidth;
    const height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (el.width !== Math.round(width * dpr) || el.height !== Math.round(height * dpr)) {
      el.width = Math.round(width * dpr);
      el.height = Math.round(height * dpr);
    }
    pieces.current.push(...load(shot, width, height));
    if (frame.current) return;

    let last = performance.now();
    const draw = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.034);
      last = now;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      pieces.current = pieces.current.filter((p) => p.age < p.life && p.y < height + 40);
      for (const p of pieces.current) {
        p.age += dt;
        // Fired hard, slowed by the air, then it drifts down like paper.
        p.vx *= 1 - 2.2 * dt;
        p.vy = p.vy < 0 ? p.vy * (1 - 2.2 * dt) + GRAVITY * dt : Math.min(p.vy + GRAVITY * dt, FALL_LIMIT);
        p.flip += p.flipRate * dt;
        p.spin += p.turn * dt;
        p.x += (p.vx + Math.sin(p.flip * 0.6) * p.sway) * dt;
        p.y += p.vy * dt;
        const left = p.life - p.age;
        ctx.globalAlpha = left < 0.5 ? Math.max(left / 0.5, 0) : 1;
        ctx.fillStyle = p.colour;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.spin);
        ctx.scale(1, Math.cos(p.flip));
        if (p.round) {
          ctx.beginPath();
          ctx.arc(0, 0, p.w / 2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        }
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      frame.current = pieces.current.length > 0 ? requestAnimationFrame(draw) : 0;
    };
    frame.current = requestAnimationFrame(draw);
  }, [shot]);

  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    },
    [],
  );

  return (
    <canvas
      ref={canvas}
      className="pointer-events-none fixed inset-0 z-[62] h-full w-full"
      aria-hidden="true"
      data-confetti=""
    />
  );
}
