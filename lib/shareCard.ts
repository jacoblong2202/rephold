import type { SessionStats } from "@/components/training/SessionSummary";
import type { Row } from "./database.types";
import { formatShort } from "./dates";
import { MUSCLE_LABEL } from "./exercises";
import { formatClock, liftedThing, type LiftedThing } from "./session";
import { fromKg, type Unit } from "./units";

/**
 * A finished workout as a picture to post. Most looks are overlays with nothing behind them,
 * to lay over a photo or a video in a story: the numbers stacked or in a strip, a till
 * receipt, one outlined number, a loaded bar, the weight as elephants, a stamp for a record
 * and a tape up the edge. The card is a whole story in the app's own colours. Any of them
 * can be drawn over a photo, which makes a whole story.
 * Everything is drawn on a canvas on the phone; nothing is sent anywhere to make it.
 */
export type ShareStyle = "stack" | "strip" | "card" | "receipt" | "outline" | "bar" | "like" | "stamp" | "tape";

export type ShareLine = { key: string; label: string; value: string; unit?: string; hot?: boolean };
export type ShareData = {
  name: string;
  date: string;
  /** Every number the workout has, in the order the summary shows them. */
  lines: ShareLine[];
  /** The muscles it worked most, with each one's share of the most-worked. */
  muscles: { label: string; share: number }[];
  /** Each exercise with its sets and the most it was done with, for the receipt. */
  items: { name: string; sets: number; top: string }[];
  /** "+1,160 kg on last time", when today moved more. */
  against: string | null;
  /** Something everyday that weighs as much as was lifted. */
  like: LiftedThing | null;
  /** The best record of the day, for the stamp. */
  record: { name: string; value: string; unit: string } | null;
};

/** The width every picture is drawn at. A story is 1080 by 1920. */
const W = 1080;
const STORY_H = 1920;
/** Which numbers an overlay leads with: it has room for three. */
const LEAD = ["time", "lifted", "records", "sets", "reps", "exercises"];

export function shareData(session: Row<"workout_sessions">, stats: SessionStats, unit: Unit): ShareData {
  const whole = (n: number) => Math.round(n).toLocaleString("en-GB");
  const lines: (ShareLine | null)[] = [
    stats.seconds !== null && stats.seconds >= 60
      ? { key: "time", label: "Time", value: formatClock(stats.seconds) }
      : null,
    { key: "sets", label: stats.sets === 1 ? "Set" : "Sets", value: whole(stats.sets) },
    {
      key: "exercises",
      label: stats.exercises.length === 1 ? "Exercise" : "Exercises",
      value: whole(stats.exercises.length),
    },
    stats.reps > 0 ? { key: "reps", label: "Reps", value: whole(stats.reps) } : null,
    stats.lifted > 0 ? { key: "lifted", label: "Lifted", value: whole(stats.lifted), unit } : null,
    stats.records > 0
      ? { key: "records", label: stats.records === 1 ? "Record" : "Records", value: whole(stats.records), hot: true }
      : null,
  ];
  const most = Math.max(...stats.muscles.map((m) => m.sets), 1);
  const weight = (kg: number) => fromKg(kg, unit).toLocaleString("en-GB", { maximumFractionDigits: 1 });
  const items = stats.exercises
    .filter((e) => e.sets.length > 0)
    .map((e) => {
      const kg = Math.max(...e.sets.map((s) => Number(s.weight_kg)));
      const top = kg > 0 ? `${weight(kg)} ${unit}` : e.timed ? `${Math.max(...e.sets.map((s) => s.reps))} s` : "BW";
      return { name: e.item.name, sets: e.sets.length, top };
    });
  const up = stats.against ? Math.round(fromKg(stats.against.nowKg - stats.against.lastKg, unit)) : 0;
  // A new top weight makes the best stamp; failing that, whichever record came first.
  const records = stats.exercises.filter((e) => e.record !== null);
  const best =
    records
      .filter((e) => e.record!.kind === "weight")
      .sort((a, b) => Number(b.record!.set.weight_kg) - Number(a.record!.set.weight_kg))[0] ?? records[0];
  const set = best?.record?.set;
  const byReps = best ? best.record!.kind === "reps" || Number(set!.weight_kg) === 0 : false;
  return {
    items,
    against: up >= 1 ? `+${whole(up)} ${unit} on last time` : null,
    like: liftedThing(stats.liftedKg),
    record: best
      ? {
          name: best.item.name,
          value: byReps ? String(set!.reps) : weight(Number(set!.weight_kg)),
          unit: byReps ? (best.timed ? "sec" : "reps") : unit,
        }
      : null,
    name: session.workout_name,
    date: formatShort(session.date),
    lines: lines.filter((l): l is ShareLine => l !== null),
    muscles: stats.muscles.slice(0, 4).map((m) => ({ label: MUSCLE_LABEL[m.muscle], share: m.sets / most })),
  };
}

const lead = (data: ShareData) => LEAD.flatMap((key) => data.lines.filter((l) => l.key === key)).slice(0, 3);

const lineOf = (data: ShareData, key: string) => data.lines.find((l) => l.key === key);
const said = (line: ShareLine) => `${line.value} ${line.unit ?? line.label.toLowerCase()}`;
/** The one number a look is built around: the weight, or the reps or sets of a workout without any. */
const hero = (data: ShareData) => lineOf(data, "lifted") ?? lineOf(data, "reps") ?? lineOf(data, "sets")!;
/** "Upper · 40:05 · 18 sets", less whatever the look already shows large. */
const summary = (data: ShareData, keys: string[]) => [
  data.name,
  ...keys.flatMap((key) => lineOf(data, key) ?? []).map((l) => (l.key === "time" ? l.value : said(l))),
];

/** The looks this workout can be shared as. Two need something to show: a weight worth comparing, a record. */
export function shareStyles(data: ShareData): { value: ShareStyle; label: string }[] {
  const thing = data.like ? data.like.many.replace(/^./, (c) => c.toUpperCase()) : "";
  return [
    { value: "stack" as const, label: "Stats" },
    { value: "strip" as const, label: "Strip" },
    { value: "card" as const, label: "Card" },
    { value: "receipt" as const, label: "Receipt" },
    { value: "outline" as const, label: "Outline" },
    { value: "bar" as const, label: "Barbell" },
    ...(data.like ? [{ value: "like" as const, label: thing }] : []),
    ...(data.record ? [{ value: "stamp" as const, label: "Record" }] : []),
    { value: "tape" as const, label: "Tape" },
  ];
}

type Look = {
  num: string;
  text: string;
  mono: string;
  base: string;
  ink: string;
  train: string;
  record: string;
};

/** The app's own fonts and colours, read from the page so a picture never drifts from it. */
async function look(): Promise<Look> {
  const css = getComputedStyle(document.documentElement);
  const read = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  const num = `${read("--font-barlow", "system-ui")}, system-ui, sans-serif`;
  const text = `${read("--font-tight", read("--font-inter", "system-ui"))}, system-ui, sans-serif`;
  try {
    await Promise.all([
      document.fonts.load(`700 120px ${num}`, "0123456789"),
      document.fonts.load(`600 40px ${text}`),
      document.fonts.load(`700 40px ${text}`),
    ]);
  } catch {
    // A font that won't load falls back to the system's.
  }
  return {
    num,
    text,
    mono: 'ui-monospace, "SF Mono", Menlo, "Roboto Mono", monospace',
    base: read("--color-base", "#09090b"),
    ink: read("--color-ink", "#f5f6f8"),
    train: read("--color-train", "#93a4f0"),
    record: read("--color-record", "#ff9340"),
  };
}

type Ctx = CanvasRenderingContext2D;

function canvasOf(width: number, height: number): [HTMLCanvasElement, Ctx] {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return [canvas, canvas.getContext("2d")!];
}

/** Text cut to a width, with an ellipsis where it was cut. */
function fit(ctx: Ctx, text: string, max: number) {
  if (ctx.measureText(text).width <= max) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > max) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}

const alpha = (ctx: Ctx, a: number, draw: () => void) => {
  const before = ctx.globalAlpha;
  ctx.globalAlpha = before * a;
  draw();
  ctx.globalAlpha = before;
};

/** A soft shadow under everything, so white numbers still read over a bright photo. */
function shade(ctx: Ctx) {
  ctx.shadowColor = "rgb(0 0 0 / 0.5)";
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 3;
}

/** The mark: a held ring with a tick, the same shape as the app icon. */
function mark(ctx: Ctx, x: number, y: number, size: number, k: Look) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 48, size / 48);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = 6;
  ctx.strokeStyle = "rgb(255 255 255 / 0.28)";
  ctx.beginPath();
  ctx.arc(24, 24, 17, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = k.ink;
  ctx.stroke(new Path2D("M24 7a17 17 0 1 1-14.7 8.5"));
  ctx.lineWidth = 4.5;
  ctx.stroke(new Path2D("M17 24.5l5 5 9.5-10.5"));
  ctx.restore();
}

/** The mark and the name side by side. `align` says which edge `x` is. */
function brand(ctx: Ctx, x: number, y: number, size: number, k: Look, align: "left" | "center" | "right") {
  ctx.font = `700 ${Math.round(size * 0.78)}px ${k.text}`;
  const word = ctx.measureText("RepHold").width;
  const gap = size * 0.3;
  const whole = size + gap + word;
  const left = align === "center" ? x - whole / 2 : align === "right" ? x - whole : x;
  mark(ctx, left, y, size, k);
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = k.ink;
  ctx.fillText("RepHold", left + size + gap, y + size / 2 + 2);
  ctx.textBaseline = "alphabetic";
}

/** A number with its unit after it in small type, centred on `x` or starting there. */
function figure(ctx: Ctx, line: ShareLine, x: number, y: number, size: number, k: Look, align: "left" | "center") {
  const big = `700 ${size}px ${k.num}`;
  const small = `600 ${Math.round(size * 0.4)}px ${k.num}`;
  ctx.font = big;
  const valueW = ctx.measureText(line.value).width;
  ctx.font = small;
  const unitW = line.unit ? ctx.measureText(` ${line.unit}`).width : 0;
  const left = align === "center" ? x - (valueW + unitW) / 2 : x;
  ctx.textAlign = "left";
  ctx.fillStyle = line.hot ? k.record : k.ink;
  ctx.font = big;
  ctx.fillText(line.value, left, y);
  if (line.unit) {
    ctx.font = small;
    alpha(ctx, 0.8, () => ctx.fillText(` ${line.unit}`, left + valueW, y));
  }
}

// ── the two overlays ────────────────────────────────────────────────────

const STACK_ROW = 252;
const stackHeight = (rows: number) => 150 + rows * STACK_ROW + 150;

/** The name, three numbers one under another, and the mark. */
function drawStack(ctx: Ctx, data: ShareData, k: Look) {
  const rows = lead(data);
  shade(ctx);
  ctx.textAlign = "center";
  ctx.fillStyle = k.ink;
  ctx.font = `600 48px ${k.text}`;
  alpha(ctx, 0.92, () => ctx.fillText(fit(ctx, data.name, W - 160), W / 2, 92));
  rows.forEach((line, i) => {
    const top = 150 + i * STACK_ROW;
    ctx.textAlign = "center";
    ctx.fillStyle = k.ink;
    ctx.font = `500 42px ${k.text}`;
    alpha(ctx, 0.82, () => ctx.fillText(line.label, W / 2, top + 48));
    figure(ctx, line, W / 2, top + 206, 172, k, "center");
  });
  brand(ctx, W / 2, 150 + rows.length * STACK_ROW + 36, 68, k, "center");
}

const STRIP_H = 400;

/** One band: the mark and the name over three numbers in a row. */
function drawStrip(ctx: Ctx, data: ShareData, k: Look) {
  const rows = lead(data);
  shade(ctx);
  brand(ctx, 48, 40, 56, k, "left");
  ctx.textAlign = "right";
  ctx.fillStyle = k.ink;
  ctx.font = `600 40px ${k.text}`;
  alpha(ctx, 0.88, () => ctx.fillText(fit(ctx, data.name, 560), W - 48, 82));
  const column = (W - 96) / rows.length;
  // One size for all three, small enough that the widest stays inside its column.
  let size = 138;
  const widest = () =>
    Math.max(
      ...rows.map((line) => {
        ctx.font = `700 ${size}px ${k.num}`;
        const value = ctx.measureText(line.value).width;
        ctx.font = `600 ${Math.round(size * 0.4)}px ${k.num}`;
        return value + (line.unit ? ctx.measureText(` ${line.unit}`).width : 0);
      }),
    );
  while (size > 72 && widest() > column - 28) size -= 6;
  rows.forEach((line, i) => {
    const x = 48 + column * (i + 0.5);
    figure(ctx, line, x, 282, size, k, "center");
    ctx.textAlign = "center";
    ctx.fillStyle = k.ink;
    ctx.font = `500 36px ${k.text}`;
    alpha(ctx, 0.82, () => ctx.fillText(line.label, x, 344));
  });
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

// ── the six odd ones ────────────────────────────────────────────────────

/** Capitals set wide, centred on `x`. Drawn a letter at a time: not every phone spaces canvas text. */
function spaced(ctx: Ctx, text: string, x: number, y: number, gap: number) {
  const letters = [...text];
  const widths = letters.map((c) => ctx.measureText(c).width);
  let at = x - (widths.reduce((a, b) => a + b, 0) + gap * (letters.length - 1)) / 2;
  ctx.textAlign = "left";
  letters.forEach((c, i) => {
    ctx.fillText(c, at, y);
    at += widths[i] + gap;
  });
}

/** The largest size, from `from` down, at which `text` is no wider than `max`. */
function sizeFor(ctx: Ctx, text: string, font: (size: number) => string, from: number, max: number, least = 48) {
  let size = from;
  ctx.font = font(size);
  while (size > least && ctx.measureText(text).width > max) {
    size -= 6;
    ctx.font = font(size);
  }
  return size;
}

/** Pieces of one line with dots between, centred or from the left. A `hot` piece takes the record colour. */
function pieces(ctx: Ctx, parts: { text: string; hot?: boolean }[], x: number, y: number, k: Look, centre: boolean) {
  const gap = ctx.measureText("  ·  ").width;
  const widths = parts.map((p) => ctx.measureText(p.text).width);
  let at = centre ? x - (widths.reduce((a, b) => a + b, 0) + gap * (parts.length - 1)) / 2 : x;
  ctx.textAlign = "left";
  parts.forEach((p, i) => {
    ctx.fillStyle = p.hot ? k.record : k.ink;
    ctx.fillText(p.text, at, y);
    at += widths[i];
    if (i < parts.length - 1) {
      ctx.fillStyle = k.ink;
      alpha(ctx, 0.6, () => ctx.fillText("  ·  ", at, y));
      at += gap;
    }
  });
}

const RECEIPT_W = 732;
const RECEIPT_ROWS = 8;
const receiptRows = (data: ShareData) => {
  const shown = data.items.slice(0, data.items.length > RECEIPT_ROWS ? RECEIPT_ROWS - 1 : RECEIPT_ROWS);
  const rows = shown.map((item) => [`${item.sets} × ${item.name}`, item.top]);
  if (shown.length < data.items.length) rows.push([`+ ${data.items.length - shown.length} more`, ""]);
  return rows;
};
const receiptTotals = (data: ShareData) => {
  const sets = lineOf(data, "sets");
  const reps = lineOf(data, "reps");
  const time = lineOf(data, "time");
  const records = lineOf(data, "records");
  return [
    ...(time ? [["TIME", time.value]] : []),
    reps ? ["SETS / REPS", `${sets?.value} / ${reps.value}`] : ["SETS", sets?.value ?? ""],
    ...(records ? [["RECORDS", records.value]] : []),
  ];
};
const receiptPaper = (data: ShareData) =>
  54 + 72 + 54 + 48 + receiptRows(data).length * 51 + 48 + receiptTotals(data).length * 51 + 84 + 48 + 132 + 75 + 42;
const receiptHeight = (data: ShareData) => receiptPaper(data) + 170;

/** A till receipt on white paper, a little askew: every exercise, then the totals. */
function drawReceipt(ctx: Ctx, data: ShareData, k: Look) {
  const paperH = receiptPaper(data);
  const pad = 48;
  const left = -RECEIPT_W / 2 + pad;
  const right = RECEIPT_W / 2 - pad;
  ctx.save();
  ctx.translate(W / 2, receiptHeight(data) / 2);
  ctx.rotate((-3 * Math.PI) / 180);
  ctx.translate(0, -paperH / 2);
  ctx.save();
  ctx.shadowColor = "rgb(0 0 0 / 0.45)";
  ctx.shadowBlur = 60;
  ctx.shadowOffsetY = 24;
  ctx.fillStyle = k.ink;
  ctx.fillRect(-RECEIPT_W / 2, 0, RECEIPT_W, paperH);
  ctx.restore();

  ctx.fillStyle = k.base;
  ctx.strokeStyle = k.base;
  let y = 54;
  const rule = () => {
    ctx.save();
    ctx.lineWidth = 4;
    ctx.setLineDash([14, 10]);
    ctx.beginPath();
    ctx.moveTo(left, y + 24);
    ctx.lineTo(right, y + 24);
    ctx.stroke();
    ctx.restore();
    y += 48;
  };
  const row = (a: string, b: string, size = 33, weight = 400, height = 51) => {
    ctx.font = `${weight} ${size}px ${k.mono}`;
    ctx.textAlign = "right";
    ctx.fillText(b, right, y + height * 0.7);
    const room = right - left - ctx.measureText(b).width - 24;
    ctx.textAlign = "left";
    ctx.fillText(fit(ctx, a, room), left, y + height * 0.7);
    y += height;
  };

  ctx.font = `600 54px ${k.mono}`;
  spaced(ctx, "REPHOLD", 0, y + 54, 9);
  y += 72;
  ctx.font = `400 33px ${k.mono}`;
  ctx.textAlign = "center";
  ctx.fillText(fit(ctx, `${data.name} · ${data.date}`.toUpperCase(), right - left), 0, y + 36);
  y += 54;
  rule();
  for (const [a, b] of receiptRows(data)) row(a, b);
  rule();
  for (const [a, b] of receiptTotals(data)) row(a, b);
  const total = hero(data);
  y += 18;
  row(
    total.unit ? "TOTAL LIFTED" : `TOTAL ${total.label.toUpperCase()}`,
    said(total).replace(/ (sets?|reps)$/, ""),
    45,
    600,
    66,
  );
  rule();
  // A barcode that means nothing, the same for every workout.
  y += 30;
  const bars = [6, 3, 9, 3, 3, 6, 12, 3, 6, 9, 3, 6];
  for (let x = left, i = 0; x < right - 12; i++) {
    const w = bars[i % bars.length];
    if (i % 2 === 0) ctx.fillRect(x, y, Math.min(w, right - x), 102);
    x += w;
  }
  y += 102 + 24;
  ctx.font = `400 33px ${k.mono}`;
  ctx.textAlign = "center";
  ctx.fillText("NO REFUNDS ON REPS", 0, y + 36);
  ctx.restore();
}

const outlineSize = (ctx: Ctx, data: ShareData, k: Look) =>
  sizeFor(ctx, hero(data).value, (size) => `700 ${size}px ${k.num}`, 474, W - 120, 200);
const OUTLINE_H = 860;

/** One number drawn as an outline, so the photo shows through it, with the rest in a line under it. */
function drawOutline(ctx: Ctx, data: ShareData, k: Look) {
  const line = hero(data);
  shade(ctx);
  const size = outlineSize(ctx, data, k);
  ctx.textAlign = "center";
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(6, size / 60);
  ctx.strokeStyle = k.ink;
  ctx.strokeText(line.value, W / 2, 440);
  ctx.fillStyle = k.ink;
  ctx.font = `700 90px ${k.num}`;
  spaced(ctx, (line.unit ? `${line.unit} lifted` : line.label).toUpperCase(), W / 2 + 13, 566, 27);
  ctx.font = `600 42px ${k.text}`;
  const rest = ["time", "sets", "records"].filter((key) => key !== line.key).flatMap((key) => lineOf(data, key) ?? []);
  pieces(
    ctx,
    [
      { text: fit(ctx, data.name, 380) },
      ...rest.map((l) => ({ text: l.key === "time" ? l.value : said(l), hot: l.hot })),
    ],
    W / 2,
    660,
    k,
    true,
  );
  brand(ctx, W / 2, 730, 66, k, "center");
}

const barHeight = (data: ShareData) => (data.against ? 1010 : 940);

/** The weight over a loaded bar, and how it compares with last time. */
function drawBar(ctx: Ctx, data: ShareData, k: Look) {
  const line = hero(data);
  shade(ctx);
  const size = sizeFor(
    ctx,
    `${line.value}${line.unit ? ` ${line.unit}` : ""}`,
    (s) => `700 ${s}px ${k.num}`,
    312,
    W - 260,
    160,
  );
  figure(ctx, line, W / 2, 300, size, k, "center");

  // The bar: a sleeve end, three plates, a collar, the shaft, and the same again mirrored.
  const mid = 548;
  const plates: [number, number, boolean][] = [
    [27, 132, false],
    [33, 228, false],
    [42, 336, true],
  ];
  ctx.fillStyle = k.ink;
  ctx.strokeStyle = k.ink;
  ctx.lineWidth = 8;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(W / 2, mid);
    ctx.scale(side, 1);
    ctx.fillRect(0, -9, 162, 18);
    ctx.fillRect(171, -30, 21, 60);
    let x = 201;
    for (const [w, h, solid] of [...plates].reverse()) {
      roundRect(ctx, x + 4, -h / 2 + 4, w - 8, h - 8, 9);
      if (solid) ctx.fill();
      ctx.stroke();
      x += w + 9;
    }
    ctx.fillRect(x, -9, 42, 18);
    ctx.restore();
  }

  ctx.font = `600 45px ${k.text}`;
  const rest = ["time", "sets"].filter((key) => key !== line.key);
  const [name, ...more] = summary(data, rest);
  pieces(ctx, [{ text: fit(ctx, name, 460) }, ...more.map((text) => ({ text }))], W / 2, 790, k, true);
  let y = 790;
  if (data.against) {
    y += 66;
    ctx.font = `700 42px ${k.text}`;
    ctx.textAlign = "center";
    ctx.fillStyle = k.train;
    ctx.fillText(data.against, W / 2, y);
  }
  brand(ctx, W / 2, y + 48, 66, k, "center");
}

/** Each thing as a shape in a box 120 wide and 90 tall, standing on the box's floor. */
const THINGS: Record<LiftedThing["kind"], (ctx: Ctx) => void> = {
  elephant(ctx) {
    roundRect(ctx, 30, 16, 72, 46, 21);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(30, 36, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.stroke(new Path2D("M17 44 Q9 60 15 74 Q19 80 24 73"));
    roundRect(ctx, 40, 54, 14, 28, 5);
    ctx.fill();
    roundRect(ctx, 82, 54, 14, 28, 5);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.stroke(new Path2D("M101 30 Q111 36 107 50"));
  },
  car(ctx) {
    ctx.fill(
      new Path2D("M8 70 V56 Q8 48 18 46 L34 44 L46 26 Q49 22 55 22 H80 Q86 22 90 27 L100 44 Q112 46 112 56 V70 Z"),
    );
    for (const x of [34, 88]) {
      ctx.beginPath();
      ctx.arc(x, 70, 12, 0, Math.PI * 2);
      ctx.fill();
    }
  },
  piano(ctx) {
    ctx.fill(new Path2D("M10 50 H110 V38 Q110 30 100 30 H20 Q10 30 10 40 Z"));
    ctx.fill(new Path2D("M22 30 L96 4 L100 10 L60 30 Z"));
    for (const x of [18, 58, 96]) ctx.fillRect(x, 50, 7, 32);
    ctx.fillRect(10, 50, 100, 6);
  },
  bus(ctx) {
    roundRect(ctx, 6, 6, 108, 68, 9);
    ctx.fill();
    for (const x of [30, 90]) {
      ctx.beginPath();
      ctx.arc(x, 74, 9, 0, Math.PI * 2);
      ctx.fill();
    }
  },
};

const LIKE_H = 1010;

/** The weight lifted as so many elephants, cars or pianos: the shapes, then the count in words you can read across a room. */
function drawLike(ctx: Ctx, data: ShareData, k: Look) {
  const like = data.like;
  if (!like) return;
  const left = 84;
  shade(ctx);
  ctx.fillStyle = k.ink;
  ctx.strokeStyle = k.ink;
  ctx.lineCap = "round";

  // One shape for each whole one, and half a shape for a half. Past four they would be too small to read.
  const shapes = Math.min(Math.ceil(like.count), 4);
  const half = like.count % 1 !== 0 && like.count <= 4;
  const width = Math.min(450, (W - left * 2 - (shapes - 1) * 24) / (shapes - (half ? 0.5 : 0)));
  const scale = width / 120;
  for (let i = 0; i < shapes; i++) {
    ctx.save();
    ctx.translate(left + i * (width + 24), 60 + (450 - width) * 0.75);
    if (half && i === shapes - 1) {
      ctx.beginPath();
      ctx.rect(0, -40, width / 2, 90 * scale + 80);
      ctx.clip();
    }
    ctx.scale(scale, scale);
    THINGS[like.kind](ctx);
    ctx.restore();
  }

  ctx.textAlign = "left";
  ctx.font = `600 42px ${k.text}`;
  alpha(ctx, 0.9, () => ctx.fillText("Today I lifted", left, 500));
  const whole = Math.floor(like.count);
  const count = `${whole > 0 ? whole : ""}${like.count % 1 !== 0 ? "½" : ""}`;
  ctx.font = `700 336px ${k.num}`;
  const countW = ctx.measureText(count).width;
  ctx.fillText(count, left, 770);
  const word = like.count === 1 ? like.one : like.many;
  sizeFor(ctx, word, (size) => `700 ${size}px ${k.num}`, 132, W - left * 2 - countW - 30, 60);
  ctx.fillText(word, left + countW + 30, 770);
  ctx.font = `600 42px ${k.text}`;
  const lifted = lineOf(data, "lifted");
  const [name, ...more] = summary(data, ["time"]);
  pieces(
    ctx,
    [...(lifted ? [{ text: said(lifted) }] : []), { text: fit(ctx, name, 420) }, ...more.map((text) => ({ text }))],
    left,
    850,
    k,
    false,
  );
  brand(ctx, left, 900, 66, k, "left");
}

const STAMP_H = 900;

/** A rubber stamp for the day's best record: the lift and the date round the ring, the number in the middle. */
function drawStamp(ctx: Ctx, data: ShareData, k: Look) {
  const record = data.record;
  if (!record) return;
  ctx.save();
  ctx.shadowColor = "rgb(0 0 0 / 0.45)";
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 10;
  ctx.translate(W / 2, STAMP_H / 2);
  ctx.rotate((-12 * Math.PI) / 180);
  ctx.strokeStyle = k.record;
  ctx.fillStyle = k.record;
  for (const [r, w] of [
    [330, 15],
    [300, 5],
    [196, 5],
  ]) {
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // The words go all the way round, spread to fill the ring, starting at the top.
  const words = [...`NEW RECORD • ${record.name.toUpperCase()} • ${data.date.toUpperCase()} • `];
  const radius = 232;
  const round = Math.PI * 2 * radius;
  let size = 48;
  let widths: number[] = [];
  do {
    ctx.font = `700 ${size}px ${k.num}`;
    widths = words.map((c) => ctx.measureText(c).width);
    size -= 2;
  } while (widths.reduce((a, b) => a + b, 0) > round - words.length * 3 && size >= 22);
  const gap = (round - widths.reduce((a, b) => a + b, 0)) / words.length;
  ctx.textAlign = "center";
  let along = 0;
  words.forEach((c, i) => {
    const angle = (along + widths[i] / 2) / radius;
    ctx.save();
    ctx.rotate(angle);
    ctx.fillText(c, 0, -radius);
    ctx.restore();
    along += widths[i] + gap;
  });

  ctx.font = `700 28px ${k.text}`;
  spaced(ctx, "REPHOLD", 0, -112, 7);
  sizeFor(ctx, record.value, (s) => `700 ${s}px ${k.num}`, 210, 320, 90);
  ctx.textAlign = "center";
  ctx.fillText(record.value, 0, 62);
  ctx.font = `700 60px ${k.num}`;
  spaced(ctx, record.unit.toUpperCase(), 6, 132, 12);
  ctx.restore();
}

/** A measuring tape up the left edge with the numbers reading along it, and the rest of the photo left clear. */
function drawTape(ctx: Ctx, data: ShareData, k: Look) {
  const top = 150;
  const foot = STORY_H - 110;
  shade(ctx);
  ctx.fillStyle = k.ink;
  ctx.fillRect(48, top, 7, foot - top);
  for (let y = foot, i = 0; y >= top; y -= 36, i++) ctx.fillRect(55, y - 4, i % 5 === 0 ? 66 : 36, 4);

  const parts: { text: string; hot?: boolean }[] = [
    { text: data.name.toUpperCase() },
    ...["time", "lifted", "records"]
      .flatMap((key) => lineOf(data, key) ?? [])
      .map((l) => ({ text: (l.key === "time" ? l.value : said(l)).toUpperCase(), hot: l.hot })),
  ];
  const gap = 60;
  const long = () => parts.reduce((sum, p) => sum + ctx.measureText(p.text).width, 0) + gap * (parts.length - 1);
  let size = 114;
  ctx.font = `700 ${size}px ${k.num}`;
  while (size > 54 && long() > foot - top) {
    size -= 6;
    ctx.font = `700 ${size}px ${k.num}`;
  }
  ctx.save();
  ctx.translate(150 + size * 0.74, foot);
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = "left";
  let at = 0;
  for (const p of parts) {
    ctx.fillStyle = p.hot ? k.record : k.ink;
    ctx.fillText(p.text, at, 0);
    at += ctx.measureText(p.text).width + gap;
  }
  ctx.restore();
  brand(ctx, W - 54, foot - 66, 66, k, "right");
}

type Overlay = Exclude<ShareStyle, "card">;

/** Each overlay: how tall it is, how it is drawn, and where it sits when a photo is behind it. */
const OVERLAYS: Record<
  Overlay,
  {
    height: (data: ShareData) => number;
    draw: (ctx: Ctx, data: ShareData, k: Look) => void;
    sits: "low" | "middle" | "full";
  }
> = {
  stack: { height: (data) => stackHeight(lead(data).length), draw: drawStack, sits: "low" },
  strip: { height: () => STRIP_H, draw: drawStrip, sits: "low" },
  receipt: { height: receiptHeight, draw: drawReceipt, sits: "middle" },
  outline: { height: () => OUTLINE_H, draw: drawOutline, sits: "low" },
  bar: { height: barHeight, draw: drawBar, sits: "low" },
  like: { height: () => LIKE_H, draw: drawLike, sits: "low" },
  stamp: { height: () => STAMP_H, draw: drawStamp, sits: "middle" },
  tape: { height: () => STORY_H, draw: drawTape, sits: "full" },
};

// ── the card ────────────────────────────────────────────────────────────

/** The whole workout on one story-sized page. Drawn over whatever is already on the canvas. */
function drawCard(ctx: Ctx, data: ShareData, k: Look, overPhoto: boolean) {
  const left = 84;
  if (overPhoto) shade(ctx);
  brand(ctx, left, 110, 64, k, "left");

  ctx.textAlign = "left";
  ctx.fillStyle = overPhoto ? k.ink : k.train;
  ctx.font = `600 38px ${k.text}`;
  ctx.fillText("Workout complete", left, 372);
  ctx.fillStyle = k.ink;
  let size = 104;
  do {
    ctx.font = `700 ${size}px ${k.text}`;
    size -= 8;
  } while (ctx.measureText(data.name).width > W - left * 2 && size >= 64);
  ctx.fillText(fit(ctx, data.name, W - left * 2), left, 486);
  ctx.font = `500 44px ${k.text}`;
  alpha(ctx, 0.72, () => ctx.fillText(data.date, left, 560));

  const top = 690;
  const rowH = 256;
  data.lines.slice(0, 6).forEach((line, i) => {
    const x = left + (i % 2) * 470;
    const y = top + Math.floor(i / 2) * rowH;
    ctx.textAlign = "left";
    ctx.fillStyle = k.ink;
    ctx.font = `500 38px ${k.text}`;
    alpha(ctx, 0.72, () => ctx.fillText(line.label, x, y));
    figure(ctx, line, x, y + 150, 156, k, "left");
  });

  let y = top + Math.ceil(Math.min(data.lines.length, 6) / 2) * rowH + 24;
  if (data.muscles.length > 0 && y < 1500) {
    ctx.textAlign = "left";
    ctx.fillStyle = k.ink;
    ctx.font = `600 44px ${k.text}`;
    ctx.fillText("Muscles hit", left, y);
    y += 40;
    for (const muscle of data.muscles) {
      if (y > 1720) break;
      ctx.font = `500 38px ${k.text}`;
      ctx.fillStyle = k.ink;
      alpha(ctx, 0.78, () => ctx.fillText(muscle.label, left, y + 40));
      ctx.save();
      ctx.shadowColor = "transparent";
      ctx.fillStyle = "rgb(255 255 255 / 0.12)";
      roundRect(ctx, left, y + 58, W - left * 2, 14, 7);
      ctx.fill();
      ctx.fillStyle = overPhoto ? k.ink : k.train;
      roundRect(ctx, left, y + 58, Math.max(14, (W - left * 2) * muscle.share), 14, 7);
      ctx.fill();
      ctx.restore();
      y += 104;
    }
  }

  ctx.textAlign = "center";
  ctx.fillStyle = k.ink;
  ctx.font = `500 36px ${k.text}`;
  alpha(ctx, 0.56, () => ctx.fillText("rephold.app", W / 2, STORY_H - 84));
}

/** The page behind the card when there is no photo: the base colour under the workout glow. */
function drawBackdrop(ctx: Ctx, k: Look) {
  ctx.fillStyle = k.base;
  ctx.fillRect(0, 0, W, STORY_H);
  const glow = ctx.createRadialGradient(W / 2, -160, 0, W / 2, -160, 1300);
  glow.addColorStop(0, k.train);
  glow.addColorStop(1, "transparent");
  alpha(ctx, 0.34, () => {
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, STORY_H);
  });
}

/** A photo filling the story, darkened where the numbers go. */
async function drawPhoto(ctx: Ctx, photo: Blob, style: ShareStyle) {
  const bitmap = await createImageBitmap(photo, { imageOrientation: "from-image" });
  const scale = Math.max(W / bitmap.width, STORY_H / bitmap.height);
  const w = bitmap.width * scale;
  const h = bitmap.height * scale;
  ctx.drawImage(bitmap, (W - w) / 2, (STORY_H - h) / 2, w, h);
  bitmap.close();
  const sits = style === "card" ? "all" : OVERLAYS[style].sits;
  if (sits === "all" || sits === "middle") {
    // The receipt and the stamp carry their own contrast, so the photo only dims a touch.
    ctx.fillStyle = sits === "all" ? "rgb(0 0 0 / 0.55)" : "rgb(0 0 0 / 0.18)";
    ctx.fillRect(0, 0, W, STORY_H);
    return;
  }
  const from = style === "strip" ? 0.55 : 0.3;
  const dark =
    sits === "full" ? ctx.createLinearGradient(520, 0, 0, 0) : ctx.createLinearGradient(0, STORY_H * from, 0, STORY_H);
  dark.addColorStop(0, "rgb(0 0 0 / 0)");
  dark.addColorStop(1, sits === "full" ? "rgb(0 0 0 / 0.6)" : "rgb(0 0 0 / 0.72)");
  ctx.fillStyle = dark;
  ctx.fillRect(0, 0, W, STORY_H);
}

export type ShareImage = {
  blob: Blob;
  width: number;
  height: number;
  /** True when the picture has no background of its own. */
  clear: boolean;
};

/**
 * Draws the picture. Without a photo an overlay comes out with nothing behind it and only as
 * big as what is on it, so it can be dropped on a story and moved about; with one, and for
 * the card, it is a whole story.
 */
export async function renderShare(style: ShareStyle, data: ShareData, photo: Blob | null = null): Promise<ShareImage> {
  const k = await look();
  const overlay = style === "card" ? null : OVERLAYS[style];

  if (overlay && !photo) {
    const height = overlay.height(data);
    const [canvas, ctx] = canvasOf(W, height);
    overlay.draw(ctx, data, k);
    return { blob: await png(canvas), width: W, height, clear: true };
  }

  const [canvas, ctx] = canvasOf(W, STORY_H);
  if (photo) await drawPhoto(ctx, photo, style);
  else drawBackdrop(ctx, k);
  if (!overlay) {
    drawCard(ctx, data, k, photo !== null);
  } else {
    // Low on the photo, clear of where a story puts its own buttons, or in the middle of it.
    const height = overlay.height(data);
    const low = STORY_H - height - (style === "strip" ? 260 : 210);
    ctx.translate(
      0,
      overlay.sits === "full" ? 0 : overlay.sits === "middle" ? (STORY_H - height) / 2 : Math.max(low, 120),
    );
    overlay.draw(ctx, data, k);
  }
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("no image"))), photo ? "image/jpeg" : "image/png", 0.92),
  );
  return { blob, width: W, height: STORY_H, clear: false };
}

const png = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("no image"))), "image/png"),
  );
