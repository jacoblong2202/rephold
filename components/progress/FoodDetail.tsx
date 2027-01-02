"use client";

import { ChevronRight } from "@/components/ui/icons";
import { useEffect, useState } from "react";
import { Stat } from "@/components/ui/Stat";
import { Bars } from "@/components/you/Bars";
import { cn } from "@/lib/cn";
import type { Row } from "@/lib/database.types";
import { formatShort, formatTime } from "@/lib/dates";
import type { DietOverview, FoodMeasure, Period } from "@/lib/overview";
import { logFloor, useStore } from "@/lib/store";
import { Block, ListBlock, Loading, plural, ROW, whole, type Loaded } from "./parts";

const DAYS_SHOWN = 7;

/** Calories and protein in full: each on its own chart, then every logged day. */
export function FoodDetail({
  period,
  today,
  overview,
  goals,
  onDay,
}: {
  period: Period;
  today: string;
  overview: Loaded<DietOverview>;
  goals: { calories: number | null; protein: number };
  onDay: (date: string) => void;
}) {
  const [all, setAll] = useState(false);

  if (overview === undefined) return <Loading label="Loading food" className="h-64" />;
  if (overview === null) {
    return <p className="text-callout text-ink-2">Couldn&apos;t load your food. Check your connection.</p>;
  }
  if (overview.loggedDays === 0) return <p className="text-callout text-ink-2">No food logged {period.phrase}.</p>;

  const grams = (n: number | null) => (n === null ? "–" : whole(n));
  const shown = all ? overview.days : overview.days.slice(0, DAYS_SHOWN);
  const chart = (
    title: string,
    measure: FoodMeasure,
    unit: string,
    goal: number | null,
    note: string,
    color: string,
    dim: string,
  ) => (
    <Block title={title}>
      <p className="flex items-baseline gap-1.5">
        <span className="num text-title1 font-bold leading-none">{grams(measure.average)}</span>
        <span className="text-callout text-ink-2">{unit} a day</span>
      </p>
      <Bars
        key={period.span}
        title={`${title}, ${period.each} by ${period.each}`}
        bars={period.buckets.map((b, i) => ({ label: b.label, name: b.name, value: measure.perBucket[i] }))}
        describe={(bar) =>
          bar.value === 0 ? "Nothing logged" : `${whole(bar.value)} ${unit}${period.each === "day" ? "" : " a day"}`
        }
        reference={goal}
        color={color}
        dim={dim}
      />
      {goal ? <p className="text-caption text-ink-2">{note}</p> : null}
    </Block>
  );

  return (
    <div className="space-y-3">
      {overview.calories.average !== null
        ? chart(
            "Calories",
            overview.calories,
            "kcal",
            goals.calories,
            `The dashed line is your ${whole(goals.calories ?? 0)} kcal goal. ${overview.calories.hit} of ${plural(overview.calories.days, "day")} landed within 10% of it.`,
            "bg-accent",
            "bg-accent/40",
          )
        : null}
      {chart(
        "Protein",
        overview.protein,
        "g",
        goals.protein,
        `The dashed line is your ${goals.protein} g target. You reached it on ${overview.protein.hit} of ${plural(overview.protein.days, "day")}.`,
        "bg-protein",
        "bg-protein/45",
      )}

      {overview.carbs !== null ? (
        <div className="grid grid-cols-3 gap-2">
          <Stat label="Carbs a day" value={grams(overview.carbs)} unit="g" />
          <Stat label="Fat a day" value={grams(overview.fat)} unit="g" />
          <Stat label="Days logged" value={whole(overview.loggedDays)} />
        </div>
      ) : null}

      <ListBlock title="Logged days" caption="Tap a day to see what you ate.">
        {shown.map((day) => (
          <li key={day.date}>
            <button type="button" onClick={() => onDay(day.date)} className={ROW}>
              <span className="min-w-0 flex-1 truncate text-body font-semibold">
                {day.date === today ? "Today" : formatShort(day.date)}
              </span>
              <span className="num shrink-0 text-callout text-ink-2">
                {day.with_calories > 0 ? `${whole(day.calories)} kcal · ` : ""}
                {whole(day.protein_g)} g
              </span>
              <ChevronRight className="size-5 shrink-0 text-ink-3" aria-hidden="true" />
            </button>
          </li>
        ))}
        {overview.days.length > DAYS_SHOWN ? (
          <li>
            <button
              type="button"
              onClick={() => setAll((v) => !v)}
              aria-expanded={all}
              className={cn(ROW, "text-callout font-semibold text-ink-2")}
            >
              {all ? "Show fewer" : `Show all ${overview.days.length}`}
            </button>
          </li>
        ) : null}
      </ListBlock>
    </div>
  );
}

/** What was eaten on one day. Recent days are already on the phone. */
export function FoodDayEntries({ date }: { date: string }) {
  const { data, today, supabase } = useStore();
  const local = Boolean(today && date >= logFloor(today));
  const [fetched, setFetched] = useState<Loaded<Row<"protein_logs">[]>>(undefined);

  useEffect(() => {
    if (local) return;
    let live = true;
    void supabase
      .from("protein_logs")
      .select("*")
      .eq("date", date)
      .order("created_at")
      .then((res) => {
        if (live) setFetched(res.error ? null : res.data);
      });
    return () => {
      live = false;
    };
  }, [local, date, supabase]);

  const entries = local ? (data?.proteinLogs.filter((l) => l.date === date) ?? []) : fetched;
  if (entries === undefined) return <Loading label="Loading the day" />;
  if (entries === null) {
    return <p className="text-callout text-ink-2">Couldn&apos;t load this day. Check your connection.</p>;
  }
  if (entries.length === 0) return <p className="text-callout text-ink-2">Nothing logged on this day.</p>;

  const calories = entries.reduce((sum, e) => sum + (e.calories ?? 0), 0);
  const protein = entries.reduce((sum, e) => sum + e.grams, 0);
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2">
        <Stat label="Calories" value={calories > 0 ? whole(calories) : "–"} unit={calories > 0 ? "kcal" : undefined} />
        <Stat label="Protein" value={whole(protein)} unit="g" />
        <Stat label={entries.length === 1 ? "Entry" : "Entries"} value={whole(entries.length)} />
      </div>
      <ul className="divide-y divide-line rounded-tile border border-line bg-fill px-4">
        {entries.map((e) => (
          <li key={e.id} className="flex items-center gap-3 py-3">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-body font-semibold">{e.label ?? "Protein"}</span>
              <span className="block text-caption text-ink-2">{formatTime(e.created_at)}</span>
            </span>
            <span className="num shrink-0 text-right text-callout text-ink-2">
              {e.calories !== null ? `${whole(e.calories)} kcal · ` : ""}
              {whole(e.grams)} g
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
