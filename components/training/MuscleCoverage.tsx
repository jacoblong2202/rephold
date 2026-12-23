import { cn } from "@/lib/cn";
import {
  emptyGroups,
  formatSets,
  groupCredit,
  GROUP_LABEL,
  type Exercise,
  type Group,
} from "@/lib/exercises";

const ORDER: Group[] = ["chest", "back", "shoulders", "arms", "legs", "core"];

/** Sets per muscle group for a list of exercises. `times` is how often the list runs. */
export function coverageOf(
  exercises: { name: string; target_sets: number }[],
  info: (name: string) => Exercise | null,
  times = 1,
): Record<Group, number> {
  const totals = emptyGroups();
  for (const e of exercises) {
    const found = info(e.name);
    if (!found) continue;
    for (const [group, value] of Object.entries(groupCredit(found)) as [Group, number][]) {
      totals[group] += value * e.target_sets * times;
    }
  }
  return totals;
}

export const addCoverage = (a: Record<Group, number>, b: Record<Group, number>) => {
  const sum = emptyGroups();
  for (const g of ORDER) sum[g] = a[g] + b[g];
  return sum;
};

/** What a workout, or a week of them, gives each muscle group. */
export function MuscleCoverage({ title, totals }: { title: string; totals: Record<Group, number> }) {
  const max = Math.max(...ORDER.map((g) => totals[g]), 1);
  return (
    <section className="material px-4 pb-4 pt-3.5" aria-label={title}>
      <h2 className="pb-2.5 text-caption font-semibold text-ink-3">{title}</h2>
      <ul className="grid grid-cols-3 gap-x-3 gap-y-3">
        {ORDER.map((g) => {
          const value = totals[g];
          return (
            <li key={g}>
              <p className="flex items-baseline justify-between gap-1">
                <span className={cn("truncate text-[0.75rem] font-medium", value === 0 ? "text-ink-3" : "text-ink-2")}>
                  {GROUP_LABEL[g]}
                </span>
                <span className={cn("num text-headline font-bold leading-none", value === 0 && "text-ink-3")}>
                  {formatSets(value)}
                </span>
              </p>
              <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
                <span
                  className="fill-in block h-full rounded-full bg-accent transition-[width] duration-500 ease-out-quint"
                  style={{ width: `${(value / max) * 100}%` }}
                />
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
