import { useEffect, useSyncExternalStore } from "react";
import { addDays, fromISO } from "./dates";
import { computeDay, type DayInput } from "./day";

/**
 * Reminders are local notifications set by the phone app that wraps these pages.
 * The pages work out what to say and when, and hand the list over; the phone app
 * replaces whatever it had scheduled. Nothing is sent from a server.
 */
export type ReminderSettings = {
  on: boolean;
  morning: string;
  evening: string;
  /** Alert when a rest between sets is over and the app isn't on screen. */
  rest: boolean;
};
export type Reminder = { at: number; title: string; body: string };

const KEY = "rephold.reminders.v1";
const CHANGED = "rephold:reminder-settings";
/** What the phone app answers with: whether it may notify, and how many are set. */
export const REMINDER_REPLY = "rephold:reminders";
const DEFAULTS: ReminderSettings = { on: false, morning: "08:00", evening: "20:00", rest: true };
/** How far ahead reminders are set each time the app is opened. */
const DAYS_AHEAD = 14;
/** After that, someone who hasn't opened the app hears from it this many days on, then not again. */
const COMEBACK_DAYS = [17, 24, 38];
const OFFER_KEY = "rephold.reminders.offered";

type Bridge = { postMessage: (message: string) => void };
const bridge = (): Bridge | null =>
  typeof window === "undefined"
    ? null
    : ((window as unknown as { ReactNativeWebView?: Bridge }).ReactNativeWebView ?? null);

const isTime = (v: unknown): v is string => typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);

let cachedRaw: string | null | undefined;
let cached: ReminderSettings = DEFAULTS;

function readSettings(): ReminderSettings {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    // Storage switched off: reminders stay off.
  }
  if (raw === cachedRaw) return cached;
  cachedRaw = raw;
  cached = DEFAULTS;
  try {
    const saved: unknown = raw ? JSON.parse(raw) : null;
    if (saved && typeof saved === "object") {
      const s = saved as Partial<ReminderSettings>;
      cached = {
        on: s.on === true,
        morning: isTime(s.morning) ? s.morning : DEFAULTS.morning,
        evening: isTime(s.evening) ? s.evening : DEFAULTS.evening,
        rest: s.rest !== false,
      };
    }
  } catch {
    // Unreadable: fall back to the defaults.
  }
  return cached;
}

export function saveReminderSettings(next: ReminderSettings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Not kept: the switch will read as off next time.
  }
  window.dispatchEvent(new Event(CHANGED));
}

const subscribe = (notify: () => void) => {
  window.addEventListener(CHANGED, notify);
  return () => window.removeEventListener(CHANGED, notify);
};
const never = () => () => undefined;

export const useReminderSettings = () => useSyncExternalStore(subscribe, readSettings, () => DEFAULTS);
/** True inside the phone app, which is the only place reminders can be set. */
export const useInPhoneApp = () => useSyncExternalStore(never, () => bridge() !== null, () => false);

/** Asks the phone app whether it may notify. With `prompt`, it asks the person if it hasn't yet. */
export function askPhoneForReminders(prompt: boolean) {
  bridge()?.postMessage(JSON.stringify({ type: "reminders-allow", prompt }));
}

/** Sets the phone's alert for the end of a rest, or takes it away. Does nothing in a plain browser. */
export function setRestAlert(rest: { endsAt: number; name: string } | null) {
  const wanted = rest && readSettings().rest ? rest : null;
  bridge()?.postMessage(
    JSON.stringify({ type: "rest", at: wanted?.endsAt ?? null, title: "Rest over", body: wanted ? `Next set: ${wanted.name}` : "" }),
  );
}

const readOffer = () => {
  try {
    return localStorage.getItem(OFFER_KEY) === null;
  } catch {
    return false;
  }
};
/** True until the offer of reminders has been answered on this phone. */
export const useReminderOffer = () => useSyncExternalStore(subscribe, readOffer, () => false);
export function closeReminderOffer() {
  try {
    localStorage.setItem(OFFER_KEY, "1");
  } catch {
    // Not kept: the offer shows again next time.
  }
  window.dispatchEvent(new Event(CHANGED));
}

const list = (names: string[]) =>
  names.length <= 4 ? names.join(", ") : `${names.slice(0, 3).join(", ")} and ${names.length - 3} more`;

const at = (date: string, time: string) => {
  const day = fromISO(date);
  const [hour, minute] = time.split(":").map(Number);
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, minute).getTime();
};

/**
 * The reminders for the next two weeks, then three further apart for someone who has
 * stopped opening the app. Today's leave out whatever is already done, and a day that
 * already counts gets no evening one. Later days can only go on what is planned for them,
 * and are worked out again whenever the app is opened.
 */
export function planReminders(data: DayInput, today: string, settings: ReminderSettings, now = Date.now()): Reminder[] {
  if (!settings.on) return [];
  const reminders: Reminder[] = [];
  for (let i = 0; i < DAYS_AHEAD; i++) {
    const date = addDays(today, i);
    const day = computeDay(data, date);
    const open = day.activeHabits.filter((h) => !day.tickedHabitIds.has(h.id));
    const workout = !day.restDay && !day.trained ? (day.scheduled[0]?.name ?? "Training") : null;

    const morning = open.filter((h) => h.time_of_day === "morning").map((h) => h.name);
    const first = [...morning, ...(workout ? [`${workout} today`] : [])];
    if (first.length > 0) reminders.push({ at: at(date, settings.morning), title: "This morning", body: list(first) });

    const left = Math.max(0, day.proteinTarget - day.proteinTotal);
    const later = [
      ...(left > 0 ? [i === 0 && day.proteinTotal > 0 ? `${left} g protein to go` : "Protein"] : []),
      ...(workout ? [workout] : []),
      // The morning ones had their own reminder on a day that hasn't started yet.
      ...open.filter((h) => i === 0 || h.time_of_day !== "morning").map((h) => h.name),
    ];
    if (later.length > 0 && !day.complete) {
      reminders.push({ at: at(date, settings.evening), title: "Still open today", body: list(later) });
    }
  }
  for (const days of COMEBACK_DAYS) {
    reminders.push({
      at: at(addDays(today, days), settings.evening),
      title: "Your plan is still here",
      body: "One workout or one meal logged is enough to pick it back up.",
    });
  }
  return reminders.filter((r) => r.at > now + 60_000).sort((a, b) => a.at - b.at);
}

/** Keeps the phone's reminders in step with what is logged. Does nothing in a plain browser. */
export function useReminderSync(data: DayInput | null, today: string | null) {
  const settings = useReminderSettings();
  useEffect(() => {
    const phone = bridge();
    if (!phone || !data || !today) return;
    // Ticks come in bursts; one handover after they settle is enough.
    const timer = setTimeout(() => {
      phone.postMessage(JSON.stringify({ type: "reminders", items: planReminders(data, today, settings) }));
    }, 1200);
    return () => clearTimeout(timer);
  }, [data, today, settings]);
}
