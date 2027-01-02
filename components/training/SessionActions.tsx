"use client";

import { ChevronRight } from "@/components/ui/icons";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import type { Row } from "@/lib/database.types";
import { addDays, formatDayMonth, formatShort, WEEKDAY_LONG, weekdayOf } from "@/lib/dates";
import { haptic } from "@/lib/haptics";
import { useStore } from "@/lib/store";

type Session = Row<"workout_sessions">;

/** How far back the list of days goes. Anything older is picked by date. */
const DAYS_BACK = 14;

/**
 * Moving or deleting a workout that is already finished: one logged on the wrong day, or one
 * that shouldn't be there at all. Moving keeps every set; deleting asks first and says what goes.
 */
export function SessionActions({
  session,
  sets,
  action,
  onClose,
  onMoved,
  onDeleted,
}: {
  /** The finished workout. Null keeps both sheets closed. */
  session: Session | null;
  /** Sets logged in it, so the delete sheet can say what goes. */
  sets: number;
  action: "move" | "delete" | null;
  onClose: () => void;
  /** Also called when a move is undone, with the day it went back to. */
  onMoved?: (date: string, id: string) => void;
  onDeleted?: () => void;
}) {
  const { deleteSession, toast } = useStore();
  const [deleting, setDeleting] = useState(false);
  const name = session?.workout_name ?? "workout";

  return (
    <>
      <Sheet open={Boolean(session) && action === "move"} onClose={onClose} title={`Move ${name}`}>
        {session ? (
          <MoveChoices
            session={session}
            onDone={(date) => {
              onClose();
              onMoved?.(date, session.id);
            }}
          />
        ) : null}
      </Sheet>

      <Sheet open={Boolean(session) && action === "delete"} onClose={onClose} title={`Delete ${name}?`}>
        {session ? (
          <div className="space-y-4">
            <p className="text-callout text-ink-2">
              {formatShort(session.date)}
              {sets > 0 ? `, with the ${sets} ${sets === 1 ? "set" : "sets"} logged in it` : ""}. Any records set in it
              go too. This can&apos;t be undone.
            </p>
            <Button
              variant="danger"
              size="lg"
              className="w-full"
              loading={deleting}
              onClick={async () => {
                setDeleting(true);
                const ok = await deleteSession(session);
                setDeleting(false);
                if (!ok) return;
                toast({ title: `${session.workout_name} deleted` });
                onClose();
                onDeleted?.();
              }}
            >
              Delete workout
            </Button>
            <Button variant="ghost" className="w-full" onClick={onClose}>
              Keep it
            </Button>
          </div>
        ) : null}
      </Sheet>
    </>
  );
}

function MoveChoices({ session, onDone }: { session: Session; onDone: (date: string) => void }) {
  const { data, today, moveSession, toast } = useStore();
  const [other, setOther] = useState("");
  if (!data || !today) return null;

  const pick = async (date: string) => {
    if (!(await moveSession(session, date))) return;
    haptic("light");
    onDone(date);
    toast({
      title: `${session.workout_name} moved to ${formatDayMonth(date)}`,
      action: {
        label: "Undo",
        onClick: async () => {
          if (await moveSession({ ...session, date }, session.date)) onDone(session.date);
        },
      },
    });
  };
  // What else was done on a day, and whether this same workout is already there.
  const doneOn = (date: string) =>
    data.sessions.filter((s) => s.date === date && s.completed_at && s.id !== session.id);
  const takes = (date: string) =>
    !doneOn(date).some((s) => s.workout_id !== null && s.workout_id === session.workout_id);
  const days = Array.from({ length: DAYS_BACK }, (_, i) => addDays(today, -i)).filter(
    (d) => d !== session.date && takes(d),
  );
  const otherOk = other !== "" && other <= today && other !== session.date;

  return (
    <div className="space-y-3">
      <p className="text-callout text-ink-2">
        Logged on {formatShort(session.date)}. Every set moves with it, and both days are counted again.
      </p>
      <ul className="-mx-2 max-h-[44dvh] overflow-y-auto overscroll-contain">
        {days.map((date) => {
          const also = doneOn(date);
          return (
            <li key={date}>
              <button
                type="button"
                className="pressable flex min-h-14 w-full items-center gap-3 rounded-tile px-2 text-left active:bg-fill"
                onClick={() => void pick(date)}
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-body font-semibold">
                    {date === today
                      ? "Today"
                      : date === addDays(today, -1)
                        ? "Yesterday"
                        : WEEKDAY_LONG[weekdayOf(date)]}
                    <span className="font-normal text-ink-3"> · {formatDayMonth(date)}</span>
                  </span>
                  <span className="block truncate text-caption text-ink-2">
                    {also.length > 0 ? `Also has ${also.map((s) => s.workout_name).join(", ")}` : "Nothing logged"}
                  </span>
                </span>
                <ChevronRight className="size-5 shrink-0 text-ink-3" aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>
      <div className="flex items-end gap-2 border-t border-line pt-3">
        <label className="min-w-0 flex-1">
          <span className="block pb-1.5 text-caption font-medium text-ink-2">Another date</span>
          <input
            type="date"
            value={other}
            max={today}
            onChange={(e) => setOther(e.target.value)}
            className="min-h-12 w-full rounded-control border border-line bg-fill px-4 text-body focus:border-accent focus:outline-none"
          />
        </label>
        <Button className="shrink-0" disabled={!otherOk} onClick={() => void pick(other)}>
          Move
        </Button>
      </div>
    </div>
  );
}
