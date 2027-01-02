"use client";

import { Camera, Dumbbell, Footprints, Keyboard, Scale, Sparkles, type LucideProps } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, type ComponentType } from "react";
import { Spinner } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { canScanLive } from "@/lib/food";
import { haptic } from "@/lib/haptics";
import { plannedRunsFor, planName } from "@/lib/run";
import { useTracker } from "@/lib/runTracker";
import { handOffScan } from "@/lib/scanHandoff";
import { useStore } from "@/lib/store";

/**
 * The plus button's sheet: the things a person logs, each one tap from here, and the coach.
 * Food leads, because it is logged most often.
 */
export function PlusSheet({
  open,
  onClose,
  onWeight,
}: {
  open: boolean;
  onClose: () => void;
  /** Weight has its own sheet, opened once this one has gone. */
  onWeight: () => void;
}) {
  const router = useRouter();
  const { data, day, today, example, startSession } = useStore();
  const { run: liveRun } = useTracker();
  const plannedRun = data && today && !data.runs.some((r) => r.date === today) ? plannedRunsFor(data.runPlans, today)[0] : undefined;
  const cameraRef = useRef<HTMLInputElement>(null);
  const [starting, setStarting] = useState(false);

  const go = (href: string) => {
    onClose();
    router.push(href);
  };

  // The Diet page does the scan. With no live camera to open there, the phone's own
  // camera takes the photo here, while this is still the tap that asked for it.
  const scan = () => {
    haptic("medium");
    if (canScanLive()) {
      handOffScan({ kind: "live" });
      go("/diet");
    } else {
      cameraRef.current?.click();
    }
  };

  const live = example
    ? undefined
    : data?.sessions.filter((s) => !s.completed_at).sort((a, b) => b.started_at.localeCompare(a.started_at))[0];
  const planned = day && !day.restDay && !day.trained ? day.scheduled[0] : undefined;

  async function workout() {
    haptic("medium");
    if (live) return go(`/training/session?id=${live.id}`);
    if (!planned) return go(data?.workouts.length ? "/training" : "/training/workout");
    setStarting(true);
    const id = await startSession(planned);
    setStarting(false);
    if (id) go(`/training/session?id=${id}`);
  }

  return (
    <Sheet open={open} onClose={onClose} title="Log">
      <div className="grid grid-cols-2 gap-2.5">
        <Tile icon={Camera} label="Scan food" note="Photo of your meal" onClick={scan} />
        <Tile
          icon={Keyboard}
          label="Type food"
          note="Describe your meal"
          onClick={() => {
            haptic("light");
            handOffScan({ kind: "type" });
            go("/diet");
          }}
        />
        <Tile
          icon={Dumbbell}
          label={live ? "Continue workout" : planned ? "Start workout" : "Workout"}
          note={live ? live.workout_name : planned ? planned.name : day?.trained ? "Done today" : "Pick one to start"}
          busy={starting}
          onClick={workout}
        />
        <Tile
          icon={Footprints}
          label={liveRun ? "Continue run" : "Start run"}
          note={liveRun ? liveRun.name : plannedRun ? planName(plannedRun) : "Track it or log it"}
          onClick={() => {
            haptic("medium");
            go(liveRun ? "/running/run" : plannedRun ? `/running/run?plan=${plannedRun.id}` : "/running/run");
          }}
        />
        <Tile
          icon={Scale}
          label="Weight"
          note="Log a weigh-in"
          onClick={() => {
            haptic("light");
            onClose();
            onWeight();
          }}
        />
        <Tile
          icon={Sparkles}
          label="AI coach"
          note="Ask about your progress"
          onClick={() => {
            haptic("light");
            go("/coach");
          }}
        />
      </div>
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          handOffScan({ kind: "file", file });
          go("/diet");
        }}
      />
    </Sheet>
  );
}

function Tile({
  icon: Icon,
  label,
  note,
  busy,
  wide,
  onClick,
}: {
  icon: ComponentType<LucideProps>;
  label: string;
  note: string;
  busy?: boolean;
  /** Takes the whole row: the odd one out at the end. */
  wide?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      className={`pressable flex min-w-0 rounded-[20px] bg-fill p-3.5 text-left ${
        wide ? "col-span-2 min-h-[68px] items-center gap-3" : "min-h-[104px] flex-col items-start justify-between"
      }`}
    >
      <span className="grid size-10 place-items-center rounded-full bg-fill-strong" aria-hidden="true">
        {busy ? <Spinner /> : <Icon className="size-5" strokeWidth={1.8} />}
      </span>
      <span className="block w-full min-w-0">
        <span className="block truncate text-callout font-semibold">{label}</span>
        <span className="block truncate text-caption text-ink-2">{note}</span>
      </span>
    </button>
  );
}
