"use client";

import { ArrowDown, ArrowUp, Check, Copy, Dumbbell, HeartHandshake, Share } from "@/components/ui/icons";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useId, useState, type FormEvent, type ReactNode } from "react";
import { Button, IconButton } from "@/components/ui/Button";
import { FieldLabel } from "@/components/ui/controls";
import { FlameMark } from "@/components/ui/FlameMark";
import { ErrorState, PageHeader, Screen, Skeleton } from "@/components/ui/primitives";
import { Sheet } from "@/components/ui/Sheet";
import { cn } from "@/lib/cn";
import { haptic } from "@/lib/haptics";
import { fillOf, formatLifted, PARTNER_PROBLEM, toSide, weightChange, weightShape, type Side } from "@/lib/partner";
import { shownCode } from "@/lib/social";
import { useStore } from "@/lib/store";
import { formatWeight, fromKg } from "@/lib/units";

type Asking = "invite" | "join" | "leave" | null;

/** What partners see of each other, said the same way wherever it is asked for. */
const SHARED = "Partners see each other's day, streak, food, training and body weight.";

const DAYS = ["M", "T", "W", "T", "F", "S", "S"];
const whole = (n: number) => Math.round(n).toLocaleString("en-GB");

/** Each side keeps one colour on every card: yours is the app's, your partner's the cream. */
const hueOf = (side: Side) => (side.me ? "var(--color-signal)" : "var(--color-carbs)");
const levelOf = (hue: string) =>
  `linear-gradient(180deg, ${hue} 0%, ${hue} 18%, color-mix(in oklab, ${hue} 68%, transparent) 100%)`;

/**
 * Partner: you and one other person side by side. Today as two levels, then food, the
 * training week and body weight, each drawn the same way for both.
 */
export function PartnerScreen({ tabs }: { tabs: ReactNode }) {
  const pathname = usePathname();
  const { status, data, today, supabase, toast, reload } = useStore();
  const userId = data?.userId;
  const [sides, setSides] = useState<Side[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [asking, setAsking] = useState<Asking>(null);

  const fetchView = useCallback(
    async (date: string) => (await supabase.rpc("partner_view", { p_today: date })).data,
    [supabase],
  );
  const show = useCallback((rows: Parameters<typeof toSide>[0][] | null) => {
    setFailed(rows === null);
    if (rows) setSides(rows.map(toSide));
  }, []);
  const load = useCallback(async () => {
    if (today) show(await fetchView(today));
  }, [today, fetchView, show]);

  // Read again each time the tab is opened, so the page is never a visit old.
  const here = pathname === "/social";
  useEffect(() => {
    if (!userId || !here || !today) return;
    let live = true;
    void fetchView(today).then((rows) => {
      if (live) show(rows);
    });
    return () => {
      live = false;
    };
  }, [userId, here, today, fetchView, show]);

  if (status === "error" || (failed && sides === null)) {
    return (
      <Screen>
        <PageHeader title="Social" />
        {tabs}
        <ErrorState
          title="Couldn't load your partner"
          onRetry={() => {
            void reload();
            void load();
          }}
        />
      </Screen>
    );
  }

  if (status === "loading" || !data || !today || sides === null) {
    return (
      <Screen>
        <PageHeader title="Social" />
        {tabs}
        <div role="status" aria-label="Loading your partner" className="space-y-3">
          <Skeleton className="h-[212px] w-full !rounded-[24px]" />
          <Skeleton className="h-[220px] w-full !rounded-[24px]" />
          <Skeleton className="h-[220px] w-full !rounded-[24px]" />
        </div>
      </Screen>
    );
  }

  const me = sides.find((s) => s.me);
  const partner = sides.find((s) => !s.me);

  const sheets = (
    <>
      <Sheet open={asking === "invite"} onClose={() => setAsking(null)} title="Invite your partner">
        {asking === "invite" ? <Invite /> : null}
      </Sheet>
      <Sheet open={asking === "join"} onClose={() => setAsking(null)} title="Enter a partner code">
        {asking === "join" ? (
          <Join
            onDone={async () => {
              setAsking(null);
              await load();
            }}
          />
        ) : null}
      </Sheet>
      <Sheet open={asking === "leave" && Boolean(partner)} onClose={() => setAsking(null)} title="Stop being partners?">
        {partner ? (
          <div className="space-y-4">
            <p className="text-callout text-ink-2">
              You and {partner.shown} stop seeing each other&apos;s food, training and weight straight away.
            </p>
            <div className="flex flex-col gap-2">
              <Button
                variant="danger"
                onClick={async () => {
                  setAsking(null);
                  const res = await supabase.rpc("leave_partner");
                  if (res.error) return toast({ title: "Couldn't do that. Check your connection." });
                  haptic("warning");
                  await load();
                  toast({ title: `You and ${partner.shown} are no longer partners` });
                }}
              >
                Stop being partners
              </Button>
              <Button variant="ghost" onClick={() => setAsking(null)}>
                Stay partners
              </Button>
            </div>
          </div>
        ) : null}
      </Sheet>
    </>
  );

  if (!me || !partner) {
    return (
      <Screen>
        <PageHeader title="Social" />
        {tabs}
        <section className="pane flex flex-col gap-4 !p-5">
          <span className="grid size-12 place-items-center rounded-full bg-fill-strong" aria-hidden="true">
            <HeartHandshake className="size-6" strokeWidth={1.8} />
          </span>
          <div className="space-y-1.5">
            <h2 className="text-title2 font-bold tracking-[-0.02em]">Do it with one person</h2>
            <p className="text-callout text-ink-2">{SHARED}</p>
          </div>
          <div className="flex flex-col gap-2 pt-1">
            <Button variant="primary" size="lg" onClick={() => setAsking("invite")}>
              Invite your partner
            </Button>
            <Button onClick={() => setAsking("join")}>Enter a partner code</Button>
          </div>
        </section>
        {sheets}
      </Screen>
    );
  }

  const pair: [Side, Side] = [me, partner];

  return (
    <Screen>
      <PageHeader title="Social" />
      {tabs}

      <section className="pane flex items-end gap-2 !px-4 !py-[18px]" aria-label="Today">
        <Standing side={me} />
        <Level side={me} />
        <Level side={partner} />
        <Standing side={partner} end />
      </section>

      <section className="pane space-y-3" aria-label="Food today">
        <h2 className="text-headline font-bold tracking-[-0.01em]">Food today</h2>
        <Halves pair={pair}>
          {(side) => (
            <div className="grid grid-cols-3 gap-1.5">
              <Gauge side={side} label="Kcal" value={whole(side.calories)} fill={fillOf(side.calories, side.calorieGoal)} goal={side.calorieGoal === null ? null : whole(side.calorieGoal)} />
              <Gauge side={side} label="Protein" value={`${whole(side.protein)} g`} fill={fillOf(side.protein, side.proteinGoal)} goal={`${whole(side.proteinGoal)} g`} />
              <Gauge side={side} label="Fat" value={`${whole(side.fat)} g`} fill={fillOf(side.fat, side.fatGoal)} goal={side.fatGoal === null ? null : `${whole(side.fatGoal)} g`} />
            </div>
          )}
        </Halves>
      </section>

      <section className="pane space-y-3" aria-label="Training this week">
        <h2 className="text-headline font-bold tracking-[-0.01em]">Training this week</h2>
        <Halves pair={pair}>{(side) => <Training side={side} />}</Halves>
      </section>

      <section className="pane space-y-3" aria-label="Weight over 30 days">
        <h2 className="text-headline font-bold tracking-[-0.01em]">Weight, 30 days</h2>
        <Halves pair={pair}>{(side) => <Weight side={side} />}</Halves>
      </section>

      <button
        type="button"
        onClick={() => setAsking("leave")}
        className="pressable mx-auto block min-h-11 px-4 text-callout font-semibold text-ink-2"
      >
        Stop being partners
      </button>

      {sheets}
    </Screen>
  );
}

function Face({ side, size }: { side: Side; size: number }) {
  const box = { width: size, height: size };
  if (side.avatar) {
    // eslint-disable-next-line @next/next/no-img-element -- a tiny data URL made on the person's device
    return <img src={side.avatar} alt="" className="shrink-0 rounded-full object-cover" style={box} />;
  }
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full font-bold text-on-cta"
      style={{ ...box, background: hueOf(side), fontSize: Math.round(size * 0.41) }}
      aria-hidden="true"
    >
      {side.shown.charAt(0).toUpperCase()}
    </span>
  );
}

/** One side of the top card: who it is, how far today has got, and the streak. */
function Standing({ side, end = false }: { side: Side; end?: boolean }) {
  return (
    <div className={cn("flex min-w-0 flex-1 flex-col gap-2", end ? "items-end" : "items-start")}>
      <Face side={side} size={44} />
      <p className="max-w-full truncate text-body font-semibold leading-tight">{side.shown}</p>
      <p className="num text-[2.5rem] leading-none">{side.pct}%</p>
      <p
        className="flex h-[34px] items-center gap-1.5 rounded-full bg-fill px-3"
        aria-label={side.streak === 1 ? "1 day streak" : `${side.streak} day streak`}
      >
        <FlameMark size={17} lit={side.streak > 0} />
        <span className="num text-[1.375rem] leading-none" aria-hidden="true">
          {side.streak}
        </span>
      </p>
    </div>
  );
}

/** Today as a level in a glass: it stands beside the other person's, so the two compare at a glance. */
function Level({ side }: { side: Side }) {
  return (
    <div
      role="img"
      aria-label={`${side.shown}: ${side.pct}% of today done`}
      className="relative h-[176px] w-[48px] shrink-0 overflow-hidden rounded-[18px] bg-white/[0.08] ring-1 ring-inset ring-white/10"
    >
      <span
        className="absolute inset-x-0 bottom-0 rounded-t-[12px] transition-[height] duration-700 ease-out-quint"
        style={{ height: `${side.pct}%`, background: levelOf(hueOf(side)) }}
      />
      {[25, 50, 75].map((at) => (
        <span key={at} className="absolute inset-x-0 h-px bg-white/[0.16]" style={{ bottom: `${at}%` }} />
      ))}
    </div>
  );
}

/** A card's two halves, each under the name of whose it is. */
function Halves({ pair, children }: { pair: [Side, Side]; children: (side: Side) => ReactNode }) {
  return (
    <div className="grid grid-cols-2">
      {pair.map((side, i) => (
        <div key={side.id} className={cn("flex min-w-0 flex-col gap-2", i === 0 ? "pr-3" : "border-l border-line-strong pl-3")}>
          <p className="flex items-center gap-1.5">
            <Face side={side} size={22} />
            <span className="truncate text-sm font-semibold">{side.shown}</span>
          </p>
          {children(side)}
        </div>
      ))}
    </div>
  );
}

/** One of the day's food numbers over a glass filled as far as it has got towards its goal. */
function Gauge({ side, label, value, fill, goal }: { side: Side; label: string; value: string; fill: number; goal: string | null }) {
  return (
    <div
      role="img"
      aria-label={goal === null ? `${label} ${value}, no goal set` : `${label} ${value} of ${goal}`}
      className="flex flex-col items-center gap-1.5"
    >
      <span className="num whitespace-nowrap text-[1.1875rem] leading-none">{value}</span>
      <span className="relative h-[92px] w-full overflow-hidden rounded-[14px] bg-white/[0.08] ring-1 ring-inset ring-white/10">
        <span
          className="absolute inset-x-0 bottom-0 rounded-t-[9px] transition-[height] duration-700 ease-out-quint"
          style={{ height: `${fill}%`, background: levelOf(hueOf(side)) }}
        />
      </span>
      <span className="text-xs font-semibold">{label}</span>
    </div>
  );
}

function Training({ side }: { side: Side }) {
  const { unit } = useStore();
  const hue = hueOf(side);
  const done = side.week.filter((mark) => mark === "done").length;
  const planned = side.week.filter((mark) => mark === "planned").length;
  return (
    <>
      <div
        role="img"
        aria-label={`${done} ${done === 1 ? "workout" : "workouts"} done this week, ${planned} still planned`}
        className="grid grid-cols-7 gap-[3px]"
      >
        {side.week.map((mark, i) => (
          <span key={i} className="flex flex-col gap-1 text-center">
            {mark === "done" ? (
              <span className="grid h-[34px] place-items-center rounded-[9px] text-on-cta" style={{ background: hue }}>
                <Dumbbell className="size-3.5" strokeWidth={2.4} aria-hidden="true" />
              </span>
            ) : mark === "planned" ? (
              <span className="h-[34px] rounded-[9px] border-2 border-dashed" style={{ borderColor: hue }} />
            ) : (
              <span className="h-[34px] rounded-[9px] bg-white/[0.08]" />
            )}
            <span className="text-xs font-semibold text-ink-2">{DAYS[i]}</span>
          </span>
        ))}
      </div>
      <p className="flex min-h-11 items-center justify-between gap-1.5 rounded-[14px] bg-fill py-1 pl-3 pr-2.5">
        <span className="truncate text-callout font-semibold">{side.workout ?? "Rest day"}</span>
        {side.workout === null ? null : side.trained ? (
          <span className="flex h-7 shrink-0 items-center gap-1 rounded-full px-2.5 text-caption font-bold text-on-cta" style={{ background: hue }}>
            <Check className="size-3.5" strokeWidth={2.6} aria-hidden="true" />
            Done
          </span>
        ) : (
          <span className="flex h-7 shrink-0 items-center rounded-full bg-fill-strong px-2.5 text-caption font-semibold">To do</span>
        )}
      </p>
      <p className="flex items-baseline gap-1.5">
        <span className="num text-[1.5rem] leading-none">{formatLifted(side.liftedKg, unit)}</span>
        <span className="text-caption text-ink-2">lifted</span>
      </p>
    </>
  );
}

const CHART = { width: 147, height: 60 };

function Weight({ side }: { side: Side }) {
  const { unit } = useStore();
  const wash = useId();
  const hue = hueOf(side);
  const latest = side.weights.at(-1);
  const change = weightChange(side.weights);
  const shape = weightShape(side.weights, CHART.width, CHART.height);
  const shift = change === null ? null : Math.abs(fromKg(Math.abs(change), unit));

  if (!latest) {
    return (
      <>
        <p className="num text-[1.75rem] leading-none text-ink-2">–</p>
        <div className="h-[60px] rounded-[14px] bg-white/[0.05]" aria-label="No weigh-ins in the last 30 days" role="img" />
      </>
    );
  }

  return (
    <>
      <p className="flex items-center justify-between gap-1">
        <span className="num whitespace-nowrap text-[1.75rem] leading-none">{formatWeight(latest.kg, unit)}</span>
        {change !== null && shift !== null && shift > 0 ? (
          <span
            className="flex h-7 shrink-0 items-center gap-0.5 rounded-full bg-fill-strong pl-1.5 pr-2"
            aria-label={`${change < 0 ? "Down" : "Up"} ${shift.toLocaleString("en-GB", { maximumFractionDigits: 1 })} ${unit} in 30 days`}
          >
            {change < 0 ? (
              <ArrowDown className="size-3.5" strokeWidth={2.4} aria-hidden="true" />
            ) : (
              <ArrowUp className="size-3.5" strokeWidth={2.4} aria-hidden="true" />
            )}
            <span className="num text-[1.0625rem] leading-none" aria-hidden="true">
              {shift.toLocaleString("en-GB", { maximumFractionDigits: 1 })}
            </span>
          </span>
        ) : null}
      </p>
      {shape ? (
        <svg
          role="img"
          aria-label={`${side.shown === "You" ? "Your" : `${side.shown}'s`} weight over the last 30 days`}
          viewBox={`0 0 ${CHART.width} ${CHART.height}`}
          preserveAspectRatio="none"
          className="block h-[60px] w-full"
          fill="none"
        >
          <defs>
            <linearGradient id={wash} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={hue} stopOpacity="0.5" />
              <stop offset="1" stopColor={hue} stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={shape.area} fill={`url(#${wash})`} />
          <path d={shape.line} stroke={hue} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
      ) : (
        <div className="h-[60px] rounded-[14px] bg-white/[0.05]" aria-hidden="true" />
      )}
    </>
  );
}

/** Makes a code when it opens, and offers it to copy or send. */
function Invite() {
  const { supabase, toast } = useStore();
  const [code, setCode] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void supabase.rpc("partner_invite").then((res) => {
      if (!live) return;
      if (res.error || !res.data) {
        setProblem(PARTNER_PROBLEM[res.error?.message ?? ""] ?? "Couldn't make a code. Check your connection and try again.");
      } else setCode(res.data);
    });
    return () => {
      live = false;
    };
  }, [supabase]);

  if (problem) {
    return (
      <p role="alert" className="pb-2 text-callout text-ink-2">
        {problem}
      </p>
    );
  }

  const shown = code ? shownCode(code) : null;
  const message = `Be my partner on RepHold. Open Social, tap Partner, then Enter a partner code: ${shown}. We'll see each other's day, streak, food, training and body weight. The code works once and runs out in 7 days.`;

  async function copy() {
    if (!shown) return;
    try {
      await navigator.clipboard.writeText(shown);
      haptic("success");
      toast({ title: "Code copied" });
    } catch {
      toast({ title: "Couldn't copy. Press and hold the code instead." });
    }
  }

  async function share() {
    if (!shown) return;
    if (!navigator.share) return copy();
    try {
      await navigator.share({ text: message });
    } catch {
      // Closed without sending: nothing to say.
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex min-h-[64px] items-center justify-between gap-3 rounded-[18px] bg-fill py-2 pl-4 pr-2">
        {shown ? (
          <p className="num select-all text-[1.75rem] tracking-[0.08em]" aria-label={`Partner code ${shown.split("").join(" ")}`}>
            {shown}
          </p>
        ) : (
          <Skeleton className="h-8 w-40" />
        )}
        <IconButton label="Copy code" onClick={copy} disabled={!shown}>
          <Copy className="size-5" strokeWidth={1.8} aria-hidden="true" />
        </IconButton>
      </div>
      <p className="px-1 text-caption text-ink-2">{SHARED} The code works once and runs out after 7 days.</p>
      <Button variant="primary" size="lg" className="w-full" onClick={share} disabled={!shown}>
        <Share className="size-5" strokeWidth={1.8} aria-hidden="true" />
        Share invite
      </Button>
    </div>
  );
}

function Join({ onDone }: { onDone: () => void }) {
  const { supabase } = useStore();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const clean = code.replace(/[^a-z0-9]/gi, "");

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (clean.length < 8 || busy) return;
    setBusy(true);
    setProblem(null);
    const res = await supabase.rpc("join_partner", { p_code: clean });
    setBusy(false);
    if (res.error) {
      haptic("warning");
      return setProblem(PARTNER_PROBLEM[res.error.message] ?? "Couldn't check that code. Check your connection and try again.");
    }
    if (!res.data) {
      haptic("warning");
      return setProblem("That code isn't right, has been used, or has run out. Ask for a new one.");
    }
    haptic("success");
    onDone();
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <FieldLabel htmlFor="partner-code">Partner code</FieldLabel>
        <input
          id="partner-code"
          className="field num !text-[1.5rem] uppercase tracking-[0.12em]"
          value={code}
          maxLength={12}
          placeholder="ABCD-2345"
          autoComplete="off"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          onChange={(e) => setCode(e.target.value)}
        />
      </div>
      <p className="px-1 text-caption text-ink-2">{SHARED}</p>
      {problem ? (
        <p role="alert" className="px-1 text-callout text-ink-2">
          {problem}
        </p>
      ) : null}
      <Button type="submit" variant="primary" size="lg" className="w-full" loading={busy} disabled={clean.length < 8}>
        Become partners
      </Button>
    </form>
  );
}
