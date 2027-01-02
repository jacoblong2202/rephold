"use client";

import { ChevronRight } from "@/components/ui/icons";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Stat } from "@/components/ui/Stat";
import { formatDay, TrendChart } from "@/components/weight/TrendChart";
import { goalDateLabel } from "@/lib/onboarding";
import { weightOverview, type Period } from "@/lib/overview";
import type { Unit } from "@/lib/units";
import { bodyWeightIn, goalOutlook, TREND_MIN_SPAN, type WeighIn } from "@/lib/weight";
import { Block, plural, ROW } from "./parts";

const SHOWN = 8;

/** Body weight in full: the line to run a finger along, the goal, and the weigh-ins behind it. */
export function WeightDetail({
  period,
  weighIns,
  goalKg,
  goalDate,
  unit,
  today,
  onLog,
}: {
  period: Period;
  weighIns: WeighIn[];
  goalKg: number | null;
  goalDate: string | null;
  unit: Unit;
  today: string;
  onLog: () => void;
}) {
  const latest = weighIns.at(-1);
  if (!latest) {
    return (
      <div className="space-y-4">
        <p className="text-callout text-ink-2">
          Weigh in whenever suits you. The same time of day each time gives the steadiest line.
        </p>
        <Button variant="primary" className="w-full" onClick={onLog}>
          Log weight
        </Button>
      </div>
    );
  }

  const { inside, before, changeKg } = weightOverview(weighIns, period);
  const outlook = goalKg === null ? null : goalOutlook(weighIns, goalKg, goalDate, today);
  const signed = (kg: number) => {
    const n = bodyWeightIn(Math.abs(kg), unit);
    return n < 0.05 ? "0.0" : `${kg > 0 ? "+" : "−"}${n.toFixed(1)}`;
  };
  const newest = [...inside].reverse();

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2">
        <Stat label="Latest" value={bodyWeightIn(latest.weight_kg, unit).toFixed(1)} unit={unit} />
        <Stat
          label="Change"
          value={changeKg === null ? "–" : signed(changeKg)}
          unit={changeKg === null ? undefined : unit}
        />
        {outlook ? (
          <Stat
            label="To your goal"
            value={outlook.reached ? "0.0" : bodyWeightIn(outlook.leftKg, unit).toFixed(1)}
            unit={unit}
          />
        ) : (
          <Stat label="Weigh-ins" value={String(inside.length)} />
        )}
      </div>

      <Block title="Trend">
        <TrendChart
          key={period.span}
          points={inside}
          before={before}
          goalKg={goalKg}
          unit={unit}
          today={today}
          from={before ? period.from : null}
        />
      </Block>

      {outlook ? (
        <Block title={`Goal: ${bodyWeightIn(goalKg!, unit).toFixed(1)} ${unit}`}>
          <div className="h-2 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
            <div
              className="fill-in h-full rounded-full bg-accent"
              style={{ width: `${outlook.share * 100}%`, minWidth: outlook.share > 0 ? 8 : 0 }}
            />
          </div>
          <p className="text-callout text-ink-2">
            {outlook.reached
              ? "You've reached your goal weight."
              : outlook.date?.from === "trend"
                ? `At the rate of your recent weigh-ins, you'd get there around ${goalDateLabel(outlook.date.on, today)}.`
                : outlook.date
                  ? `Planned for ${goalDateLabel(outlook.date.on, today)}.`
                  : `Three weigh-ins over ${TREND_MIN_SPAN} days or more, heading towards your goal, give it a date.`}
          </p>
        </Block>
      ) : null}

      <Button variant="primary" className="w-full" onClick={onLog}>
        Log weight
      </Button>

      <section className="rounded-tile border border-line bg-fill p-1.5" aria-label="Weigh-ins">
        <h3 className="px-2.5 pb-1 pt-2.5 text-headline font-semibold">Weigh-ins</h3>
        {newest.length > 0 ? (
          <ul className="divide-y divide-line px-2.5">
            {newest.slice(0, SHOWN).map((w, i) => {
              const earlier = newest[i + 1] ?? before;
              return (
                <li key={w.id} className="flex min-h-[52px] items-center gap-3">
                  <span className="min-w-0 flex-1 truncate text-body text-ink-2">
                    {w.date === today ? "Today" : formatDay(w.date, today)}
                  </span>
                  {earlier ? (
                    <span className="num text-callout text-ink-2">
                      {signed(Number(w.weight_kg) - Number(earlier.weight_kg))}
                    </span>
                  ) : null}
                  <span className="num w-[72px] shrink-0 text-right text-headline font-bold">
                    {bodyWeightIn(w.weight_kg, unit).toFixed(1)} {unit}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="px-2.5 pb-2 text-callout text-ink-2">None {period.phrase}.</p>
        )}
        <Link href="/weight?from=progress" className={ROW}>
          <span className="flex-1 text-body font-semibold">
            {newest.length > SHOWN
              ? `All ${plural(weighIns.length, "weigh-in")} and your goal`
              : "Edit weigh-ins and your goal"}
          </span>
          <ChevronRight className="size-5 text-ink-3" aria-hidden="true" />
        </Link>
      </section>
    </div>
  );
}
