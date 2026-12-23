"use client";

import { Reorder, useDragControls } from "framer-motion";
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  ArrowUpDown,
  ChevronRight,
  GripVertical,
  History,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Chip, ToggleRow } from "@/components/ui/controls";
import { haptic } from "@/lib/haptics";
import { formatRest, REST_OPTIONS, type PlanItem } from "@/lib/plan";

/** Per-exercise settings inside a live session. */
export function ExerciseOptions({
  item,
  loggedSets,
  onBodyweight,
  onRest,
  onSwap,
  onReorder,
  onRemove,
}: {
  item: PlanItem;
  loggedSets: number;
  onBodyweight: (next: boolean) => void;
  onRest: (seconds: number) => void;
  onSwap: () => void;
  /** Left out when there is nothing to reorder it against. */
  onReorder?: () => void;
  onRemove: () => void;
}) {
  const [confirmRemove, setConfirmRemove] = useState(false);
  return (
    <div className="space-y-5">
      <ToggleRow
        label="Bodyweight"
        hint="No weight to enter. Records count reps."
        checked={item.bodyweight}
        onChange={onBodyweight}
      />

      <div>
        <p className="px-1 pb-2 text-callout font-medium text-ink-2">Rest between sets</p>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Rest between sets">
          <Chip selected={item.rest_seconds === 0} onClick={() => onRest(0)}>
            Off
          </Chip>
          {REST_OPTIONS.map((s) => (
            <Chip key={s} selected={item.rest_seconds === s} onClick={() => onRest(s)}>
              {formatRest(s)}
            </Chip>
          ))}
        </div>
      </div>

      <div className="overflow-hidden rounded-tile border border-line bg-fill">
        <button
          type="button"
          onClick={onSwap}
          className="pressable flex min-h-[56px] w-full items-center gap-3 px-4 text-left active:bg-fill-strong"
        >
          <ArrowLeftRight className="size-5 text-ink-2" aria-hidden="true" />
          <span className="flex-1 text-body font-semibold">Swap for another exercise</span>
          <ChevronRight className="size-5 text-ink-3" aria-hidden="true" />
        </button>
        {onReorder ? (
          <button
            type="button"
            onClick={onReorder}
            className="pressable flex min-h-[56px] w-full items-center gap-3 border-t border-line px-4 text-left active:bg-fill-strong"
          >
            <ArrowUpDown className="size-5 text-ink-2" aria-hidden="true" />
            <span className="flex-1 text-body font-semibold">Move up or down</span>
            <ChevronRight className="size-5 text-ink-3" aria-hidden="true" />
          </button>
        ) : null}
        <Link
          href={`/training/exercise?name=${encodeURIComponent(item.name)}`}
          className="pressable flex min-h-[56px] items-center gap-3 border-t border-line px-4 active:bg-fill-strong"
        >
          <History className="size-5 text-ink-2" aria-hidden="true" />
          <span className="flex-1 text-body font-semibold">History and records</span>
          <ChevronRight className="size-5 text-ink-3" aria-hidden="true" />
        </Link>
      </div>

      {confirmRemove ? (
        <div className="space-y-3 rounded-tile border border-line bg-fill p-4">
          <p className="text-callout text-ink-2">
            Remove {item.name} from this session
            {loggedSets > 0 ? ` and the ${loggedSets} ${loggedSets === 1 ? "set" : "sets"} logged for it` : ""}? The
            workout itself stays as it is.
          </p>
          <div className="flex gap-2">
            <Button variant="danger" size="sm" className="flex-1" onClick={onRemove}>
              Remove
            </Button>
            <Button variant="ghost" size="sm" className="flex-1" onClick={() => setConfirmRemove(false)}>
              Keep
            </Button>
          </div>
        </div>
      ) : (
        <Button variant="ghost" className="w-full text-danger" onClick={() => setConfirmRemove(true)}>
          <Trash2 className="size-[18px]" aria-hidden="true" />
          Remove from this session
        </Button>
      )}
    </div>
  );
}

/**
 * The order of a live session's exercises. Drag a row by its handle, or step it with the
 * arrows. Each change is saved as it is made, so closing the sheet is all there is to do.
 */
export function ReorderExercises({
  items,
  onChange,
}: {
  items: { name: string; detail: string }[];
  onChange: (names: string[]) => void;
}) {
  const [order, setOrder] = useState(() => items.map((i) => i.name));
  // A drag ends after its last reorder, so the drop reads the order from here.
  const latest = useRef(order);
  const place = (next: string[]) => {
    latest.current = next;
    setOrder(next);
  };
  const step = (index: number, by: 1 | -1) => {
    const to = index + by;
    if (to < 0 || to >= order.length) return;
    const next = [...order];
    [next[index], next[to]] = [next[to], next[index]];
    haptic("selection");
    place(next);
    onChange(next);
  };
  return (
    <div className="space-y-3">
      <Reorder.Group axis="y" values={order} onReorder={place} className="space-y-2">
        {order.map((name, index) => (
          <ReorderItem
            key={name}
            name={name}
            detail={items.find((i) => i.name === name)?.detail ?? ""}
            first={index === 0}
            last={index === order.length - 1}
            onUp={() => step(index, -1)}
            onDown={() => step(index, 1)}
            onDrop={() => onChange(latest.current)}
          />
        ))}
      </Reorder.Group>
      <p className="px-1 text-caption text-ink-3">Only this session changes. The workout keeps its own order.</p>
    </div>
  );
}

function ReorderItem({
  name,
  detail,
  first,
  last,
  onUp,
  onDown,
  onDrop,
}: {
  name: string;
  detail: string;
  first: boolean;
  last: boolean;
  onUp: () => void;
  onDown: () => void;
  onDrop: () => void;
}) {
  const controls = useDragControls();
  const arrow =
    "pressable grid size-11 shrink-0 place-items-center rounded-full bg-fill-strong text-ink disabled:opacity-30";
  return (
    <Reorder.Item
      value={name}
      dragListener={false}
      dragControls={controls}
      onDragEnd={onDrop}
      className="flex min-h-[60px] items-center gap-1.5 rounded-tile border border-line bg-fill py-1.5 pl-1 pr-2"
      whileDrag={{ scale: 1.02, backgroundColor: "rgb(52 52 56)", boxShadow: "0 12px 28px rgb(0 0 0 / 0.5)" }}
    >
      <span
        role="img"
        aria-label={`Drag to reorder ${name}`}
        onPointerDown={(e) => {
          haptic("selection");
          controls.start(e);
        }}
        className="grid h-12 w-9 shrink-0 cursor-grab touch-none place-items-center text-ink-3 active:cursor-grabbing"
      >
        <GripVertical className="size-5" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-body font-semibold">{name}</span>
        <span className="block truncate text-caption text-ink-3">{detail}</span>
      </span>
      <button type="button" className={arrow} onClick={onUp} disabled={first} aria-label={`Move ${name} up`}>
        <ArrowUp className="size-[18px]" aria-hidden="true" />
      </button>
      <button type="button" className={arrow} onClick={onDown} disabled={last} aria-label={`Move ${name} down`}>
        <ArrowDown className="size-[18px]" aria-hidden="true" />
      </button>
    </Reorder.Item>
  );
}
