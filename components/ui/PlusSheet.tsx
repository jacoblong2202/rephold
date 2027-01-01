"use client";

import { Camera, Dumbbell, Keyboard, ListChecks, Scale, Sparkles, type LucideProps } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, type ComponentType } from "react";
import { Spinner } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { canScanLive } from "@/lib/food";
import { haptic } from "@/lib/haptics";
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
  const { data, day, example, startSession } = useStore();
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

  const habitsDue = day?.activeHabits.length ?? 0;

  return (
    <Sheet open={open} onClose={onClose} title="Log">
      <div className="grid grid-cols-2 gap-2.5">
        <Tile icon={Camera} label="Scan food" note="Photo of your meal" onClick={scan} />
        <Tile
          icon={Keyboard}
          label="Type food"
          note="Describe it, get the numbers"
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
          icon={ListChecks}
          label="Habits"
          note={habitsDue > 0 ? `${day?.habitsDone ?? 0} of ${habitsDue} done` : "Tick or add one"}
          onClick={() => {
            haptic("light");
            go("/habits");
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
  onClick,
}: {
  icon: ComponentType<LucideProps>;
  label: string;
  note: string;
  busy?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      className="pressable flex min-h-[104px] min-w-0 flex-col items-start justify-between rounded-[20px] bg-fill p-3.5 text-left"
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
