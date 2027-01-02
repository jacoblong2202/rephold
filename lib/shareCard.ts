import type { SessionStats } from "@/components/training/SessionSummary";
import type { Row } from "./database.types";
import { formatShort } from "./dates";
import { MUSCLE_LABEL } from "./exercises";
import { formatClock } from "./session";
import type { Unit } from "./units";

/**
 * A finished workout as a picture to post. Three looks: two see-through overlays to lay
 * over a photo or a video in a story (numbers stacked, or in one strip), and a full card in
 * the app's own colours. Any of them can be drawn over a photo, which makes a whole story.
 * Everything is drawn on a canvas on the phone; nothing is sent anywhere to make it.
 */
export type ShareStyle = "stack" | "strip" | "card";

export type ShareLine = { key: string; label: string; value: string; unit?: string; hot?: boolean };
export type ShareData = {
  name: string;
  date: string;
  /** Every number the workout has, in the order the summary shows them. */
  lines: ShareLine[];
  /** The muscles it worked most, with each one's share of the most-worked. */
  muscles: { label: string; share: number }[];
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
  return {
    name: session.workout_name,
    date: formatShort(session.date),
    lines: lines.filter((l): l is ShareLine => l !== null),
    muscles: stats.muscles.slice(0, 4).map((m) => ({ label: MUSCLE_LABEL[m.muscle], share: m.sets / most })),
  };
}

const lead = (data: ShareData) =>
  LEAD.flatMap((key) => data.lines.filter((l) => l.key === key)).slice(0, 3);

type Look = {
  num: string;
  text: string;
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
function brand(ctx: Ctx, x: number, y: number, size: number, k: Look, align: "left" | "center") {
  ctx.font = `700 ${Math.round(size * 0.78)}px ${k.text}`;
  const word = ctx.measureText("RepHold").width;
  const gap = size * 0.3;
  const left = align === "center" ? x - (size + gap + word) / 2 : x;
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

// ── the card ────────────────────────────────────────────────────────────

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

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
  if (style === "card") {
    ctx.fillStyle = "rgb(0 0 0 / 0.55)";
    ctx.fillRect(0, 0, W, STORY_H);
    return;
  }
  const from = style === "stack" ? 0.3 : 0.55;
  const dark = ctx.createLinearGradient(0, STORY_H * from, 0, STORY_H);
  dark.addColorStop(0, "rgb(0 0 0 / 0)");
  dark.addColorStop(1, "rgb(0 0 0 / 0.72)");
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
 * Draws the picture. Without a photo the two overlays come out see-through and only as big
 * as what is on them, so they can be dropped on a story and moved about; with one, and for
 * the card, it is a whole story.
 */
export async function renderShare(style: ShareStyle, data: ShareData, photo: Blob | null = null): Promise<ShareImage> {
  const k = await look();
  const overlayH = style === "stack" ? stackHeight(lead(data).length) : STRIP_H;

  if (style !== "card" && !photo) {
    const [canvas, ctx] = canvasOf(W, overlayH);
    if (style === "stack") drawStack(ctx, data, k);
    else drawStrip(ctx, data, k);
    return { blob: await png(canvas), width: W, height: overlayH, clear: true };
  }

  const [canvas, ctx] = canvasOf(W, STORY_H);
  if (photo) await drawPhoto(ctx, photo, style);
  else drawBackdrop(ctx, k);
  if (style === "card") {
    drawCard(ctx, data, k, photo !== null);
  } else {
    // The overlay sits low on the photo, clear of where a story puts its own buttons.
    ctx.translate(0, STORY_H - overlayH - (style === "stack" ? 210 : 260));
    if (style === "stack") drawStack(ctx, data, k);
    else drawStrip(ctx, data, k);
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
