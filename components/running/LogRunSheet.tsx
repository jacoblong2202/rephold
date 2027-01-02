"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Chip, Stepper } from "@/components/ui/controls";
import { Sheet } from "@/components/ui/Sheet";
import { addDays, formatShort } from "@/lib/dates";
import { haptic } from "@/lib/haptics";
import { formatPace, kmWords, paceOf } from "@/lib/run";
import { useStore } from "@/lib/store";

const FIELD = "min-h-12 w-full rounded-control border border-line bg-fill px-4 text-body focus:border-accent focus:outline-none";

/** A run written in afterwards: a treadmill, a watch, or a phone left at home. */
export function LogRunSheet({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved?: (id: string) => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Log a run">
      {open ? <Form onClose={onClose} onSaved={onSaved} /> : null}
    </Sheet>
  );
}

function Form({ onClose, onSaved }: { onClose: () => void; onSaved?: (id: string) => void }) {
  const { today, addRun, toast } = useStore();
  const [date, setDate] = useState(today ?? "");
  const [otherDay, setOtherDay] = useState(false);
  const [km, setKm] = useState(5);
  const [minutes, setMinutes] = useState("30");
  const [secs, setSecs] = useState("00");
  const [treadmill, setTreadmill] = useState(false);
  if (!today) return null;

  const yesterday = addDays(today, -1);
  const seconds = (Number.parseInt(minutes, 10) || 0) * 60 + Math.min(Number.parseInt(secs, 10) || 0, 59);
  const pace = paceOf(km * 1000, seconds);
  const ok = seconds > 0 && seconds <= 86400 && date !== "" && date <= today;

  const save = () => {
    // Noon on the day, so the run sits on it whatever the time zone does.
    const started = new Date(`${date}T12:00:00`);
    const run = addRun({
      date,
      started_at: started.toISOString(),
      completed_at: new Date(started.getTime() + seconds * 1000).toISOString(),
      name: `${kmWords(km)} km ${treadmill ? "treadmill run" : "run"}`,
      distance_m: Math.round(km * 1000),
      duration_s: seconds,
      source: "manual",
      treadmill,
    });
    if (!run) return;
    haptic("success");
    toast({ title: `Run logged for ${date === today ? "today" : formatShort(date)}` });
    onClose();
    onSaved?.(run.id);
  };

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (ok) save();
      }}
    >
      <div className="space-y-2">
        <p className="eyebrow">When</p>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Day of the run">
          <Chip selected={!otherDay && date === today} onClick={() => (setOtherDay(false), setDate(today))}>
            Today
          </Chip>
          <Chip selected={!otherDay && date === yesterday} onClick={() => (setOtherDay(false), setDate(yesterday))}>
            Yesterday
          </Chip>
          <Chip selected={otherDay} onClick={() => setOtherDay(true)}>
            Another day
          </Chip>
        </div>
        {otherDay ? (
          <input type="date" aria-label="Day of the run" className={FIELD} max={today} value={date} onChange={(e) => setDate(e.target.value)} />
        ) : null}
      </div>

      <div className="space-y-2">
        <p className="eyebrow">Distance</p>
        <Stepper label="distance" value={km} onChange={(n) => setKm(Math.round(n * 10) / 10)} min={0.5} max={100} step={0.5} unit="km" size="lg" />
      </div>

      <div className="space-y-2">
        <p className="eyebrow">Time</p>
        <div className="flex items-center gap-2">
          <label className="min-w-0 flex-1">
            <span className="sr-only">Minutes</span>
            <input
              inputMode="numeric"
              className={`${FIELD} num text-center text-title2`}
              value={minutes}
              onChange={(e) => setMinutes(e.target.value.replace(/\D/g, "").slice(0, 4))}
            />
          </label>
          <span className="num text-title2 text-ink-2" aria-hidden="true">
            :
          </span>
          <label className="min-w-0 flex-1">
            <span className="sr-only">Seconds</span>
            <input
              inputMode="numeric"
              className={`${FIELD} num text-center text-title2`}
              value={secs}
              onChange={(e) => setSecs(e.target.value.replace(/\D/g, "").slice(0, 2))}
            />
          </label>
        </div>
        <p className="px-1 text-callout text-ink-2" aria-live="polite">
          Pace <span className="num text-ink">{formatPace(pace)}</span> /km
        </p>
      </div>

      <div className="flex gap-2" role="group" aria-label="Where">
        <Chip selected={!treadmill} onClick={() => setTreadmill(false)}>
          Outdoors
        </Chip>
        <Chip selected={treadmill} onClick={() => setTreadmill(true)}>
          Treadmill
        </Chip>
      </div>

      <div className="space-y-2">
        <Button type="submit" variant="primary" size="lg" className="w-full" disabled={!ok}>
          Save run
        </Button>
        <p className="text-center text-caption text-ink-3">No route is saved with a run logged by hand. It counts the same.</p>
      </div>
    </form>
  );
}
