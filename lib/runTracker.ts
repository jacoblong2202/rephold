"use client";

import { useSyncExternalStore } from "react";
import { formatPace, metresBetween, thinRoute, type Point } from "./run";
import { uuid } from "./uuid";

/**
 * The run under way. It lives here, outside any screen, so it keeps going from page to page,
 * and on the phone until it is finished: nothing is sent while running. Positions come from
 * the phone app that wraps these pages when there is one (a page loaded over plain http is
 * refused the browser's own), else from the browser.
 */

export type GpsState = "off" | "waiting" | "ok" | "weak" | "denied" | "unavailable";
/** `auto` is a pause the app made because the runner stood still. */
export type RunStatus = "running" | "paused" | "auto";

export type LiveRun = {
  id: string;
  name: string;
  planId: string | null;
  goalKm: number | null;
  goalSeconds: number | null;
  startedAt: number;
  status: RunStatus;
  /** Moving time banked before the current stretch, in milliseconds. */
  movedMs: number;
  /** When the current stretch of running began. Null while paused. */
  resumedAt: number | null;
  distanceM: number;
  climbM: number;
  /** Seconds each whole kilometre took. */
  splits: number[];
  /** Moving time at the last whole kilometre. */
  splitAtMs: number;
  points: Point[];
  /** Seconds for a kilometre over the last few moments. Null while there is too little to go on. */
  paceNow: number | null;
};

export type RunSettings = { speak: boolean; autoPause: boolean };
export type Tracker = {
  run: LiveRun | null;
  gps: GpsState;
  fix: Point | null;
  settings: RunSettings;
  /** Whether the person has been through the screen that explains location. Null until the phone is asked. */
  asked: boolean | null;
};

/** What a finished run hands over to be saved. */
export type FinishedRun = {
  id: string;
  name: string;
  planId: string | null;
  goalKm: number | null;
  goalSeconds: number | null;
  startedAt: number;
  distanceM: number;
  durationS: number;
  pausedS: number;
  climbM: number;
  splits: number[];
  route: Point[];
};

const KEY = "rephold.run.v1";
const SETTINGS_KEY = "rephold.run.settings.v1";
const ASKED_KEY = "rephold.run.location-asked";
export const GPS_EVENT = "rephold:gps";

/** A reading worse than this many metres is not trusted. */
const MAX_ACCURACY_M = 35;
/** Less than this between readings is the phone wandering, not the runner moving. */
const MIN_STEP_M = 4;
/** Faster than this between two readings is a jump, not a person. Metres a second. */
const MAX_SPEED = 9;
/** Stood still this long, the clock waits. */
const AUTO_PAUSE_MS = 9000;
/** The stretch the current pace is read from. */
const PACE_WINDOW_MS = 20000;

type Reading = { lat: number; lng: number; acc: number; alt: number | null; t: number };
type Bridge = { postMessage: (message: string) => void };

const bridge = (): Bridge | null =>
  typeof window === "undefined" ? null : ((window as unknown as { ReactNativeWebView?: Bridge }).ReactNativeWebView ?? null);

let state: Tracker = { run: null, gps: "off", fix: null, settings: { speak: true, autoPause: true }, asked: null };
const listeners = new Set<() => void>();
let booted = false;
// Working values that the screens never read.
let last: Reading | null = null;
let lastAlt: number | null = null;
let lastMoveAt = 0;
let recent: { t: number; m: number }[] = [];
let stopGps: (() => void) | null = null;
let ticker: ReturnType<typeof setInterval> | null = null;
let unsaved = 0;
let wakeLock: { release: () => Promise<void> } | null = null;

function set(next: Partial<Tracker>) {
  state = { ...state, ...next };
  listeners.forEach((tell) => tell());
}

const setRun = (patch: Partial<LiveRun>) => {
  if (state.run) set({ run: { ...state.run, ...patch } });
};

/** Moving time so far, in milliseconds. */
export const movedMs = (run: LiveRun, now = Date.now()) => run.movedMs + (run.resumedAt ? Math.max(0, now - run.resumedAt) : 0);

function persist() {
  unsaved = 0;
  try {
    if (state.run) localStorage.setItem(KEY, JSON.stringify({ run: state.run, savedAt: Date.now() }));
    else localStorage.removeItem(KEY);
  } catch {
    // Storage full or switched off: the run carries on, it just won't survive the app closing.
  }
}

/** Keeps the screen on while a run is open, as a locked phone stops reporting where it is. */
function keepAwake(on: boolean) {
  bridge()?.postMessage(JSON.stringify({ type: "awake", on }));
  if (bridge()) return;
  if (!on) {
    void wakeLock?.release().catch(() => undefined);
    wakeLock = null;
    return;
  }
  const nav = navigator as Navigator & { wakeLock?: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> } };
  void nav.wakeLock
    ?.request("screen")
    .then((lock) => (wakeLock = lock))
    .catch(() => undefined);
}

function say(text: string) {
  if (!state.settings.speak) return;
  try {
    const voice = new SpeechSynthesisUtterance(text);
    voice.lang = "en-GB";
    window.speechSynthesis.speak(voice);
  } catch {
    // No speech on this phone: the screen still says it.
  }
}

const minutesAndSeconds = (seconds: number) => {
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)} minutes ${s % 60}`;
};

/** Stops the clock where it is. */
function bank(status: "paused" | "auto", at = Date.now()) {
  const run = state.run;
  if (!run || !run.resumedAt) return;
  setRun({ status, movedMs: run.movedMs + Math.max(0, at - run.resumedAt), resumedAt: null, paceNow: null });
  last = null;
  recent = [];
  persist();
}

function onReading(r: Reading) {
  const good = r.acc <= MAX_ACCURACY_M;
  set({ gps: good ? "ok" : "weak", fix: [r.lat, r.lng] });
  const run = state.run;
  if (!run || !good || run.status === "paused") return;

  if (!last) {
    last = r;
    lastAlt = r.alt;
    if (run.points.length === 0) setRun({ points: [[r.lat, r.lng]] });
    return;
  }
  const step = metresBetween([last.lat, last.lng], [r.lat, r.lng]);
  const seconds = Math.max((r.t - last.t) / 1000, 0.2);
  if (step < MIN_STEP_M) return;
  if (step / seconds > MAX_SPEED) {
    // A jump: start again from here without counting it.
    last = r;
    return;
  }
  last = r;
  lastMoveAt = Date.now();
  if (run.status === "auto") {
    // Moving again: the clock picks up, and this first step is not counted.
    setRun({ status: "running", resumedAt: Date.now() });
    return;
  }

  const distanceM = run.distanceM + step;
  const moved = movedMs(run);
  let { splits, splitAtMs, climbM } = run;
  if (Math.floor(distanceM / 1000) > splits.length) {
    const took = Math.round((moved - splitAtMs) / 1000);
    splits = [...splits, took];
    splitAtMs = moved;
    say(`${splits.length} ${splits.length === 1 ? "kilometre" : "kilometres"}. ${minutesAndSeconds(moved / 1000)}. Last kilometre, ${minutesAndSeconds(took)}.`);
  }
  if (r.alt !== null) {
    // Height wobbles by a few metres standing still, so only a real rise counts.
    if (lastAlt === null) lastAlt = r.alt;
    else if (r.alt - lastAlt >= 3) {
      climbM += r.alt - lastAlt;
      lastAlt = r.alt;
    } else if (lastAlt - r.alt >= 3) lastAlt = r.alt;
  }
  recent = [...recent.filter((p) => r.t - p.t <= PACE_WINDOW_MS), { t: r.t, m: distanceM }];
  const first = recent[0];
  const covered = distanceM - first.m;
  const paceNow = covered >= 20 ? (r.t - first.t) / 1000 / (covered / 1000) : run.paceNow;

  setRun({ distanceM, splits, splitAtMs, climbM, paceNow, points: [...run.points, [r.lat, r.lng]] });
  unsaved += 1;
  if (unsaved >= 8) persist();
}

function onGpsEvent(event: Event) {
  const d = (event as CustomEvent<Record<string, unknown>>).detail;
  if (!d || typeof d !== "object") return;
  if (d.state === "denied" || d.state === "unavailable") {
    set({ gps: d.state });
    return;
  }
  if (typeof d.lat === "number" && typeof d.lng === "number") {
    onReading({
      lat: d.lat,
      lng: d.lng,
      acc: typeof d.acc === "number" ? d.acc : 999,
      alt: typeof d.alt === "number" ? d.alt : null,
      t: typeof d.t === "number" ? d.t : Date.now(),
    });
  }
}

function startGps() {
  if (stopGps) return;
  try {
    localStorage.setItem(ASKED_KEY, "1");
  } catch {
    // It is only asked about again next time.
  }
  if (!state.asked) set({ asked: true });
  if (state.gps === "off" || state.gps === "denied" || state.gps === "unavailable") set({ gps: "waiting" });
  const native = bridge();
  if (native) {
    window.addEventListener(GPS_EVENT, onGpsEvent);
    native.postMessage(JSON.stringify({ type: "gps", on: true }));
    stopGps = () => {
      window.removeEventListener(GPS_EVENT, onGpsEvent);
      bridge()?.postMessage(JSON.stringify({ type: "gps", on: false }));
    };
    return;
  }
  if (!("geolocation" in navigator)) {
    set({ gps: "unavailable" });
    return;
  }
  const id = navigator.geolocation.watchPosition(
    (p) =>
      onReading({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, alt: p.coords.altitude, t: p.timestamp }),
    (error) => set({ gps: error.code === error.PERMISSION_DENIED ? "denied" : state.gps === "waiting" ? "unavailable" : "weak" }),
    { enableHighAccuracy: true, maximumAge: 1000, timeout: 20000 },
  );
  stopGps = () => navigator.geolocation.clearWatch(id);
}

function endGps() {
  stopGps?.();
  stopGps = null;
  last = null;
  set({ gps: "off", fix: null });
}

function watchStillness() {
  if (ticker) return;
  ticker = setInterval(() => {
    const run = state.run;
    if (run?.status === "running" && state.settings.autoPause && lastMoveAt > 0 && Date.now() - lastMoveAt > AUTO_PAUSE_MS) {
      // The clock stops at the last step taken, not nine seconds after it.
      bank("auto", lastMoveAt);
    }
  }, 1000);
}

function readSettings(): RunSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "null") as Partial<RunSettings> | null;
    return { speak: saved?.speak !== false, autoPause: saved?.autoPause !== false };
  } catch {
    return { speak: true, autoPause: true };
  }
}

/** Picks up a run the app was closed in the middle of. It comes back paused. */
function boot() {
  if (booted || typeof window === "undefined") return;
  booted = true;
  state = { ...state, settings: readSettings(), asked: locationAsked() };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as { run?: LiveRun; savedAt?: number } | null;
    const run = saved?.run;
    if (run && typeof run.id === "string" && Array.isArray(run.points)) {
      const until = typeof saved?.savedAt === "number" ? saved.savedAt : Date.now();
      state = {
        ...state,
        run: {
          ...run,
          status: "paused",
          movedMs: run.movedMs + (run.resumedAt ? Math.max(0, until - run.resumedAt) : 0),
          resumedAt: null,
          paceNow: null,
        },
      };
    }
  } catch {
    // Nothing usable was kept.
  }
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") persist();
    // The screen lock is let go when the app is put away, so it is asked for again.
    else if (state.run && state.run.status !== "paused") keepAwake(true);
  });
}

// ── what the screens call ───────────────────────────────────────────────

function locationAsked(): boolean {
  try {
    return localStorage.getItem(ASKED_KEY) === "1";
  } catch {
    return true;
  }
}

/** Starts listening for a position before a run begins, so Start has one to begin from. */
export function warmGps() {
  boot();
  startGps();
}

/** Stops listening again, unless a run needs it. */
export function coolGps() {
  if (!state.run) endGps();
}

export function setRunSettings(patch: Partial<RunSettings>) {
  boot();
  const settings = { ...state.settings, ...patch };
  set({ settings });
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Kept for this visit only.
  }
}

export function startRun(plan: { name: string; planId: string | null; goalKm: number | null; goalSeconds: number | null }) {
  boot();
  if (state.run) return;
  const now = Date.now();
  last = null;
  lastAlt = null;
  lastMoveAt = now;
  recent = [];
  set({
    run: {
      id: uuid(),
      name: plan.name,
      planId: plan.planId,
      goalKm: plan.goalKm,
      goalSeconds: plan.goalSeconds,
      startedAt: now,
      status: "running",
      movedMs: 0,
      resumedAt: now,
      distanceM: 0,
      climbM: 0,
      splits: [],
      splitAtMs: 0,
      points: state.fix ? [state.fix] : [],
      paceNow: null,
    },
  });
  startGps();
  watchStillness();
  keepAwake(true);
  persist();
}

export function pauseRun() {
  const run = state.run;
  if (!run) return;
  if (run.status === "running") bank("paused");
  else if (run.status === "auto") {
    setRun({ status: "paused" });
    persist();
  }
  keepAwake(false);
}

export function resumeRun() {
  const run = state.run;
  if (!run || run.status === "running") return;
  last = null;
  recent = [];
  lastMoveAt = Date.now();
  setRun({ status: "running", resumedAt: Date.now() });
  startGps();
  watchStillness();
  keepAwake(true);
  persist();
}

function clear() {
  if (ticker) clearInterval(ticker);
  ticker = null;
  set({ run: null });
  endGps();
  keepAwake(false);
  persist();
}

/** Ends the run and hands back what to save. The run is gone from the phone after this. */
export function finishRun(): FinishedRun | null {
  const run = state.run;
  if (!run) return null;
  const now = Date.now();
  const moved = movedMs(run, now);
  const done: FinishedRun = {
    id: run.id,
    name: run.name,
    planId: run.planId,
    goalKm: run.goalKm,
    goalSeconds: run.goalSeconds,
    startedAt: run.startedAt,
    distanceM: Math.round(run.distanceM),
    durationS: Math.round(moved / 1000),
    pausedS: Math.max(0, Math.round((now - run.startedAt - moved) / 1000)),
    climbM: Math.round(run.climbM),
    splits: run.splits,
    route: thinRoute(run.points),
  };
  clear();
  return done;
}

export const discardRun = clear;

/** "5:31", the pace over the last few moments. */
export const paceNowWords = (run: LiveRun) => formatPace(run.status === "running" ? run.paceNow : null);

const subscribe = (tell: () => void) => {
  boot();
  listeners.add(tell);
  return () => {
    listeners.delete(tell);
  };
};
const empty: Tracker = { run: null, gps: "off", fix: null, settings: { speak: true, autoPause: true }, asked: null };

/** The run under way, where the phone is, and the run settings. Redraws on every change. */
export function useTracker(): Tracker {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => empty,
  );
}
