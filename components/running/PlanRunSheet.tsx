"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Chip, Stepper, WeekdayPicker } from "@/components/ui/controls";
import { Sheet } from "@/components/ui/Sheet";
import { WEEK_ORDER } from "@/lib/dates";
import { haptic } from "@/lib/haptics";
import { KIND_LABEL, planName, RUN_KINDS, type RunKind, type RunPlan } from "@/lib/run";
import { useStore } from "@/lib/store";

/** Adds a run to the week, or changes one: what kind, how far, and on which days. */
export function PlanRunSheet({ open, plan, onClose }: { open: boolean; plan: RunPlan | null; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title={plan ? "Change this run" : "Plan a run"}>
      {open ? <Form key={plan?.id ?? "new"} plan={plan} onClose={onClose} /> : null}
    </Sheet>
  );
}

function Form({ plan, onClose }: { plan: RunPlan | null; onClose: () => void }) {
  const { data, saveRunPlan, deleteRunPlan, updateProfile, toast } = useStore();
  const [kind, setKind] = useState<RunKind>((plan?.kind as RunKind) ?? "easy");
  const [km, setKm] = useState(plan ? Number(plan.distance_km) : 5);
  const [weekdays, setWeekdays] = useState<number[]>(plan?.weekdays ?? []);
  const others = (data?.runPlans ?? []).filter((p) => p.id !== plan?.id);
  const otherKm = others.reduce((sum, p) => sum + Number(p.distance_km) * p.weekdays.length, 0);
  const weekKm = Math.round((otherKm + km * weekdays.length) * 10) / 10;
  const [goal, setGoal] = useState<number | null>(data?.profile.run_goal_km === null || !data ? null : Number(data.profile.run_goal_km));
  if (!data) return null;
  const gymDays = new Set(data.workouts.flatMap((w) => w.weekdays));
  const shownGoal = goal ?? Math.max(weekKm, 5);

  const save = async () => {
    haptic("success");
    onClose();
    const name = planName({ kind, distance_km: km });
    const saved = await saveRunPlan({ id: plan?.id, kind, distance_km: km, weekdays });
    if (goal !== null && goal !== Number(data.profile.run_goal_km)) void updateProfile({ run_goal_km: goal });
    if (saved) toast({ title: plan ? `${name} changed` : `${name} added to your week` });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Kind of run">
        {RUN_KINDS.map((k) => (
          <Chip key={k} selected={kind === k} onClick={() => setKind(k)}>
            {KIND_LABEL[k]}
          </Chip>
        ))}
      </div>

      <div className="space-y-2">
        <p className="eyebrow">Distance</p>
        <Stepper label="distance" value={km} onChange={(n) => setKm(Math.round(n * 2) / 2)} min={1} max={60} step={0.5} unit="km" size="lg" />
      </div>

      <div className="space-y-2">
        <p className="eyebrow">Days</p>
        <WeekdayPicker value={weekdays} onChange={setWeekdays} label="Days for this run" />
        <div className="grid grid-cols-7 gap-1.5" aria-hidden="true">
          {WEEK_ORDER.map((d) => (
            <span key={d} className="grid place-items-center">
              <span className={`size-1.5 rounded-full ${gymDays.has(d) ? "bg-[var(--color-signal)]" : "bg-transparent"}`} />
            </span>
          ))}
        </div>
        {gymDays.size > 0 ? (
          <p className="flex items-center gap-2 px-1 text-caption text-ink-2">
            <span className="size-1.5 rounded-full bg-[var(--color-signal)]" aria-hidden="true" />A gym day in your plan
          </p>
        ) : null}
      </div>

      <div className="space-y-2">
        <p className="eyebrow">Weekly goal</p>
        <Stepper label="weekly goal" value={shownGoal} onChange={setGoal} min={1} max={300} step={1} unit="km a week" />
        <p className="px-1 text-caption text-ink-2">Your planned runs add up to {weekKm} km a week.</p>
      </div>

      <div className="flex flex-col gap-2">
        <Button variant="primary" size="lg" disabled={weekdays.length === 0} onClick={() => void save()}>
          {plan ? "Save" : "Add to my week"}
        </Button>
        {plan ? (
          <Button
            variant="danger"
            onClick={async () => {
              onClose();
              if (await deleteRunPlan(plan.id)) toast({ title: `${planName(plan)} removed from your week` });
            }}
          >
            Remove from my week
          </Button>
        ) : null}
      </div>
    </div>
  );
}
