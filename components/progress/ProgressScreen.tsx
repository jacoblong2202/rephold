"use client";

import { useSearchParams } from "next/navigation";
import { startTransition, useCallback, useEffect, useMemo, useState } from "react";
import { ExerciseHistory } from "@/components/training/ExerciseHistory";
import { CustomExerciseForm } from "@/components/training/ExerciseLibrary";
import { Segmented } from "@/components/ui/controls";
import { GrowSheet } from "@/components/ui/GrowSheet";
import { ErrorState, PageHeader, Screen, Skeleton } from "@/components/ui/primitives";
import { Sheet } from "@/components/ui/Sheet";
import { WeightLogSheet } from "@/components/weight/WeightLogSheet";
import { formatLong, formatShort } from "@/lib/dates";
import { inHue, type Hue } from "@/lib/habitLook";
import { dietOverview, periodOf, trainingOverview, type FoodDay, type Span } from "@/lib/overview";
import { fetchProgressSessions, recordEvents, type ProgressSession } from "@/lib/progress";
import { useStore } from "@/lib/store";
import type { WeighIn } from "@/lib/weight";
import { FoodCard, GymCard, WeightProgressCard } from "./cards";
import { FoodDayEntries, FoodDetail } from "./FoodDetail";
import { GymDetail, WorkoutSets } from "./GymDetail";
import { useMilestones } from "@/components/milestones/useMilestones";
import { PhotosCard, PhotosDetail, PhotoView, useAddPhoto } from "@/components/photos/Photos";
import { usePhotos } from "@/components/photos/usePhotos";
import { Loading, Retry } from "./parts";
import { RunningCard, RunningDetail } from "./RunningDetail";
import { StreakBadges } from "./summary";
import { WeightDetail } from "./WeightDetail";

const SPANS: { value: Span; label: string }[] = [
  { value: "week", label: "W" },
  { value: "month", label: "M" },
  { value: "quarter", label: "3M" },
  { value: "year", label: "Y" },
];

const AREAS = { gym: "Gym", running: "Running", food: "Calories and protein", weight: "Weight", photos: "Progress photos" } as const;
/** The colour each part wears in its card and its pop-up. */
const AREA_HUE: Partial<Record<keyof typeof AREAS, Hue>> = {
  gym: "train",
  running: "run",
  food: "food",
  weight: "weight",
};
type Area = keyof typeof AREAS;

/** Something opened inside a pop-up. Going back returns to whatever it was opened from. */
type Item =
  | { kind: "lift"; name: string }
  | { kind: "workout"; id: string }
  | { kind: "food"; date: string }
  | { kind: "photo"; id: string };

/** The address holds the range and the open pop-up, so a page opened from here can come back to it. */
function show(next: { range?: Span; open?: Area | null }) {
  const query = new URLSearchParams(window.location.search);
  if (next.range) query.set("range", next.range);
  if (next.open) query.set("open", next.open);
  if (next.open === null) query.delete("open");
  const search = query.toString();
  window.history.replaceState(null, "", search ? `/progress?${search}` : "/progress");
}

/**
 * Progress: is the plan working. One range at the top, a card for each part of the
 * app, and the whole story of each behind a tap.
 */
export function ProgressScreen() {
  const params = useSearchParams();
  const { status, data, example, today, unit, streak, supabase, exerciseInfo, volumeOf, reload } = useStore();
  const [loaded, setSessions] = useState<ProgressSession[] | null>(null);
  // The tutorial's example history never reaches the database, so it is read from the store.
  const sessions: ProgressSession[] | null = example ? example.sessions : loaded;
  const milestones = useMilestones(sessions);
  const { photos, reload: reloadPhotos, add: addPhoto, remove: removePhoto } = usePhotos();
  const savePhoto = useAddPhoto(addPhoto);
  const [sessionsFailed, setSessionsFailed] = useState(false);
  const [food, setFood] = useState<Record<string, FoodDay[] | null>>({});
  const [attempt, setAttempt] = useState(0);
  const [trail, setTrail] = useState<Item[]>([]);
  const [logging, setLogging] = useState(false);
  const [tagging, setTagging] = useState<string | null>(null);
  const userId = data?.userId;

  const span = SPANS.find((s) => s.value === params.get("range"))?.value ?? "month";
  const area = (Object.keys(AREAS) as Area[]).find((a) => a === params.get("open")) ?? null;
  const period = useMemo(() => (today ? periodOf(span, today) : null), [span, today]);
  const from = period?.from;
  const to = period?.to;

  const loadSessions = useCallback(() => {
    void fetchProgressSessions(supabase).then((rows) => {
      setSessionsFailed(rows === null);
      if (rows) setSessions(rows);
    });
  }, [supabase]);

  useEffect(() => {
    if (userId) loadSessions();
  }, [userId, loadSessions]);

  // Food comes summed per day from the database, one range at a time.
  useEffect(() => {
    if (!userId || !from || !to) return;
    let live = true;
    void supabase.rpc("food_by_day", { p_from: from, p_to: to }).then((res) => {
      if (live) setFood((all) => ({ ...all, [from]: res.error ? (all[from] ?? null) : res.data }));
    });
    return () => {
      live = false;
    };
  }, [userId, from, to, supabase, attempt]);

  const records = useMemo(() => (sessions ? recordEvents(sessions, exerciseInfo) : []), [sessions, exerciseInfo]);
  const training = useMemo(
    () => (sessions && period ? trainingOverview(sessions, records, volumeOf, period) : null),
    [sessions, records, volumeOf, period],
  );

  const open = (next: Area) => {
    setTrail([]);
    show({ open: next });
  };
  // The address changes in a transition, so the trail does too: the card leaves showing what it showed.
  const close = useCallback(() => {
    show({ open: null });
    startTransition(() => setTrail([]));
  }, []);
  const back = useCallback(() => setTrail((t) => t.slice(0, -1)), []);

  const header = <PageHeader title="Progress" />;

  if (status === "error") {
    return (
      <Screen>
        {header}
        <ErrorState onRetry={reload} />
      </Screen>
    );
  }

  if (status === "loading" || !data || !today || !period) {
    return (
      <Screen>
        {header}
        <div role="status" aria-label="Loading your progress" className="space-y-3">
          <Skeleton className="h-11 w-full !rounded-full" />
          <div className="grid grid-cols-2 gap-3">
            <Skeleton className="h-[136px] w-full !rounded-card" />
            <Skeleton className="h-[136px] w-full !rounded-card" />
          </div>
          <Skeleton className="h-[136px] w-full !rounded-card" />
          <Skeleton className="h-[104px] w-full !rounded-card" />
        </div>
      </Screen>
    );
  }

  const { profile } = data;
  const goals = { calories: profile.calorie_target, protein: profile.protein_target_g };
  const foodRows = example
    ? example.food.filter((d) => d.date >= period.from && d.date <= period.to)
    : food[period.from];
  const diet = foodRows ? dietOverview(foodRows, period, goals) : foodRows;
  const weighIns: WeighIn[] = data.bodyWeights.map((w) => ({ ...w, weight_kg: Number(w.weight_kg) }));
  const goalKg = profile.goal_weight_kg === null ? null : Number(profile.goal_weight_kg);
  const lastDate = sessions?.filter((s) => s.completed_at).reduce((max, s) => (s.date > max ? s.date : max), "");
  const retry = () => setAttempt((n) => n + 1);
  const range = (
    <Segmented
      label="How far back: week, month, 3 months or year"
      options={SPANS}
      value={span}
      onChange={(next) => show({ range: next })}
    />
  );

  // ── the pop-up ──────────────────────────────────────────────────────
  const item = area ? trail.at(-1) : undefined;
  const push = (next: Item) => setTrail((t) => [...t, next]);
  const onLift = (name: string) => push({ kind: "lift", name });
  const workout = item?.kind === "workout" ? sessions?.find((s) => s.id === item.id) : undefined;
  const photo = item?.kind === "photo" ? photos?.find((p) => p.id === item.id) : undefined;
  // A photo added from here is for today.
  const addToday = (file: File) => savePhoto(file, today);
  const title = !area
    ? ""
    : !item
      ? AREAS[area]
      : item.kind === "lift"
        ? item.name
        : item.kind === "food"
          ? formatLong(item.date)
          : item.kind === "photo"
            ? photo
              ? formatLong(photo.date)
              : AREAS[area]
            : (workout?.workout_name ?? AREAS[area]);

  const body = item ? (
    item.kind === "lift" ? (
      <ExerciseHistory name={item.name} inSheet />
    ) : item.kind === "food" ? (
      <FoodDayEntries date={item.date} />
    ) : item.kind === "photo" ? (
      photo ? (
        <PhotoView
          photo={photo}
          onDelete={async () => {
            const ok = await removePhoto(photo);
            if (ok) back();
            return ok;
          }}
        />
      ) : null
    ) : workout ? (
      <WorkoutSets session={workout} onLift={onLift} />
    ) : null
  ) : area === "photos" ? (
    <PhotosDetail photos={photos ?? []} today={today} onPhoto={(id) => push({ kind: "photo", id })} onAdd={addToday} />
  ) : (
    <div className="space-y-3">
      {range}
      {area === "gym" ? (
        sessions && training ? (
          <GymDetail
            period={period}
            sessions={sessions}
            records={records}
            overview={training}
            onLift={onLift}
            onWorkout={(id) => push({ kind: "workout", id })}
            onTag={setTagging}
          />
        ) : sessionsFailed ? (
          <Retry onRetry={loadSessions}>Couldn&apos;t load your workouts.</Retry>
        ) : (
          <Loading label="Loading workouts" className="h-64" />
        )
      ) : area === "running" ? (
        <RunningDetail
          period={period}
          runs={data.runs}
          goalKm={profile.run_goal_km === null ? null : Number(profile.run_goal_km)}
          today={today}
        />
      ) : area === "food" ? (
        <FoodDetail
          period={period}
          today={today}
          overview={diet}
          goals={goals}
          onDay={(date) => push({ kind: "food", date })}
        />
      ) : area === "weight" ? (
        <WeightDetail
          period={period}
          weighIns={weighIns}
          goalKg={goalKg}
          goalDate={profile.goal_date}
          unit={unit}
          today={today}
          onLog={() => setLogging(true)}
        />
      ) : null}
    </div>
  );

  return (
    <Screen>
      {header}

      <StreakBadges streak={streak} earned={milestones.badges ? milestones.earned : null} />
      {range}

      <div className="grid grid-cols-2 gap-3">
        <div data-tour="progress-gym" className="min-w-0">
          <GymCard
            key={`gym:${span}`}
            period={period}
            overview={training ?? (sessionsFailed ? null : undefined)}
            lastWorkout={lastDate ? (lastDate === today ? "today" : formatShort(lastDate)) : null}
            onRetry={loadSessions}
            onOpen={() => open("gym")}
          />
        </div>
        <div className="min-w-0">
          <RunningCard key={`running:${span}`} period={period} runs={data.runs} onOpen={() => open("running")} />
        </div>
      </div>
      <FoodCard
        key={`food:${span}`}
        overview={diet}
        goals={goals}
        onRetry={retry}
        onOpen={() => open("food")}
      />
      <div data-tour="progress-weight">
        <WeightProgressCard
          key={`weight:${span}`}
          period={period}
          weighIns={weighIns}
          goalKg={goalKg}
          unit={unit}
          today={today}
          onOpen={() => open("weight")}
          onLog={() => setLogging(true)}
        />
      </div>
      <PhotosCard
        photos={photos}
        today={today}
        onOpen={() => open("photos")}
        onAdd={addToday}
        onRetry={reloadPhotos}
      />
      <GrowSheet
        open={area !== null}
        onClose={close}
        title={title}
        view={item ? `${trail.length}:${JSON.stringify(item)}` : "top"}
        onBack={item ? back : undefined}
      >
        <div style={area && AREA_HUE[area] ? inHue(AREA_HUE[area]) : undefined}>{body}</div>
      </GrowSheet>
      {/* These two open over the pop-up, so they come after it. */}
      <WeightLogSheet open={logging} onClose={() => setLogging(false)} />
      <Sheet open={tagging !== null} onClose={() => setTagging(null)} title="Set its muscle">
        {tagging !== null ? (
          <CustomExerciseForm initial={{ name: tagging }} lockName onSaved={() => setTagging(null)} />
        ) : null}
      </Sheet>
    </Screen>
  );
}
