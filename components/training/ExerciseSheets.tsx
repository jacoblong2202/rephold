"use client";

import { Reorder, useDragControls } from "framer-motion";
import { ArrowLeftRight, ArrowUpDown, ChevronRight, GripVertical, Trash2 } from "@/components/ui/icons";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Chip, ToggleRow } from "@/components/ui/controls";
import { cn } from "@/lib/cn";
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
            <span className="flex-1 text-body font-semibold">Change the order</span>
            <ChevronRight className="size-5 text-ink-3" aria-hidden="true" />
          </button>
        ) : null}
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

/** Up to this many rows fit a phone's sheet without scrolling, so the whole row can be the handle. */
const DRAG_ANYWHERE_UP_TO = 8;

/**
 * The order of a live session's exercises. Press a row and slide it to where it belongs; the
 * others step out of the way. A longer list drags by the handle only, so the sheet can still
 * scroll. Each drop is saved as it lands, so closing the sheet is all there is to do.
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
  const anywhere = items.length <= DRAG_ANYWHERE_UP_TO;
  const place = (next: string[]) => {
    // A tick in the hand each time a row changes places.
    if (next.some((name, i) => name !== latest.current[i])) haptic("selection");
    latest.current = next;
    setOrder(next);
  };
  const step = (index: number, by: 1 | -1) => {
    const to = index + by;
    if (to < 0 || to >= order.length) return;
    const next = [...order];
    [next[index], next[to]] = [next[to], next[index]];
    place(next);
    onChange(next);
  };
  return (
    <div className="space-y-3">
      <p className="px-1 text-callout text-ink-2">
        {anywhere ? "Press a row and slide it up or down." : "Slide a row up or down by its handle."}
      </p>
      <Reorder.Group axis="y" values={order} onReorder={place} className="space-y-1.5">
        {order.map((name, index) => (
          <ReorderItem
            key={name}
            name={name}
            detail={items.find((i) => i.name === name)?.detail ?? ""}
            position={index + 1}
            count={order.length}
            anywhere={anywhere}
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
  position,
  count,
  anywhere,
  onUp,
  onDown,
  onDrop,
}: {
  name: string;
  detail: string;
  position: number;
  count: number;
  /** The whole row drags, not only its handle. */
  anywhere: boolean;
  onUp: () => void;
  onDown: () => void;
  onDrop: () => void;
}) {
  const controls = useDragControls();
  return (
    <Reorder.Item
      value={name}
      dragListener={anywhere}
      dragControls={controls}
      onDragStart={() => haptic("light")}
      onDragEnd={() => {
        haptic("medium");
        onDrop();
      }}
      // With a keyboard, the arrow keys move the row.
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
        e.preventDefault();
        if (e.key === "ArrowUp") onUp();
        else onDown();
      }}
      aria-label={`${name}, ${position} of ${count}`}
      className={cn(
        "relative flex min-h-[58px] select-none items-center gap-3 rounded-tile border border-line bg-fill pl-4",
        anywhere && "cursor-grab touch-none active:cursor-grabbing",
      )}
      whileDrag={{ scale: 1.03, backgroundColor: "rgb(56 56 60)", boxShadow: "0 14px 32px rgb(0 0 0 / 0.55)", zIndex: 1 }}
      transition={{ type: "spring", stiffness: 520, damping: 42 }}
    >
      <span className="num w-4 shrink-0 text-center text-callout font-semibold text-ink-3" aria-hidden="true">
        {position}
      </span>
      <span className="min-w-0 flex-1 py-2">
        <span className="block truncate text-body font-semibold">{name}</span>
        <span className="block truncate text-caption text-ink-3">{detail}</span>
      </span>
      {/* For a screen reader, which can't drag: the same moves as buttons. */}
      <span className="sr-only">
        <button type="button" onClick={onUp} disabled={position === 1}>
          Move {name} up
        </button>
        <button type="button" onClick={onDown} disabled={position === count}>
          Move {name} down
        </button>
      </span>
      <span
        aria-hidden="true"
        onPointerDown={anywhere ? undefined : (e) => controls.start(e)}
        className="grid w-14 shrink-0 cursor-grab touch-none place-items-center self-stretch text-ink-3 active:cursor-grabbing"
      >
        <GripVertical className="size-6" />
      </span>
    </Reorder.Item>
  );
}
