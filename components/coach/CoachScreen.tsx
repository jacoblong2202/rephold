"use client";

import { ArrowLeft, ArrowUp, CalendarRange, Check, RotateCw, Sparkles, SquarePen } from "@/components/ui/icons";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button, IconButton, Spinner } from "@/components/ui/Button";
import { Sheet, useKeyboardInset } from "@/components/ui/Sheet";
import { cn } from "@/lib/cn";
import {
  allowCoach,
  askCoach,
  coachAllowed,
  coachContext,
  COACH_LIMITS,
  COACH_MESSAGE,
  readChat,
  saveChat,
  takeQuestion,
  type CoachMessage,
  type CoachTargets,
} from "@/lib/coach";
import { addDays, formatDayMonth } from "@/lib/dates";
import { haptic } from "@/lib/haptics";
import { REVIEW_ASKED } from "@/lib/monthReview";
import type { FoodDay } from "@/lib/overview";
import { fetchProgressSessions, liftTrends, type LiftTrend, type ProgressSession } from "@/lib/progress";
import { useStore } from "@/lib/store";
import { fromKg, type Unit } from "@/lib/units";
import { uuid } from "@/lib/uuid";

/**
 * The coach: a conversation about the person's own numbers. Every answer is written from a
 * summary of what they have logged, and anything it suggests changing is put to them first.
 */
export function CoachScreen() {
  const { status, data } = useStore();
  const router = useRouter();
  const back = () => (window.history.length > 1 ? router.back() : router.replace("/"));

  return (
    <main className="fixed inset-0 z-[45] mx-auto flex w-full max-w-[430px] flex-col bg-base">
      {status === "ready" && data ? (
        <Chat key={data.userId} userId={data.userId} onBack={back} />
      ) : (
        <>
          <Top onBack={back} />
          <div className="grid flex-1 place-items-center text-ink-2" role="status" aria-label="Loading the coach">
            {status === "error" ? <p className="px-8 text-center text-callout">Couldn&apos;t load your data. Go back and try again.</p> : <Spinner />}
          </div>
        </>
      )}
    </main>
  );
}

function Top({ onBack, onNew }: { onBack: () => void; onNew?: () => void }) {
  return (
    <header className="safe-top flex items-center justify-between gap-3 px-4 pb-2">
      <IconButton label="Back" onClick={onBack}>
        <ArrowLeft className="size-5" aria-hidden="true" />
      </IconButton>
      <h1 className="text-headline font-semibold tracking-[-0.02em]">Coach</h1>
      {onNew ? (
        <IconButton label="Start a new conversation" onClick={onNew}>
          <SquarePen className="size-[19px]" aria-hidden="true" />
        </IconButton>
      ) : (
        <span className="size-11" />
      )}
    </header>
  );
}

function Chat({ userId, onBack }: { userId: string; onBack: () => void }) {
  const { data, day, days, streak, unit, today, supabase, exerciseInfo, volumeOf, updateProfile, toast } = useStore();
  const [messages, setMessages] = useState<CoachMessage[]>(() => readChat(userId));
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  /** A question held while the person is asked whether the coach may use AI. */
  const [held, setHeld] = useState<string | null>(null);
  /** Undefined while loading, null when it couldn't be read: the coach then answers without it. */
  const [sessions, setSessions] = useState<ProgressSession[] | null | undefined>(undefined);
  const [food, setFood] = useState<FoodDay[] | null | undefined>(undefined);
  const list = useRef<HTMLDivElement>(null);
  const keyboard = useKeyboardInset(true);

  useEffect(() => {
    let live = true;
    void fetchProgressSessions(supabase).then((rows) => {
      if (live) setSessions(rows);
    });
    return () => {
      live = false;
    };
  }, [supabase]);

  useEffect(() => {
    if (!today) return;
    let live = true;
    void supabase.rpc("food_by_day", { p_from: addDays(today, -29), p_to: today }).then((res) => {
      if (live) setFood(res.error ? null : res.data);
    });
    return () => {
      live = false;
    };
  }, [supabase, today]);

  useEffect(() => saveChat(userId, messages), [userId, messages]);

  // The newest message stays in view.
  useEffect(() => {
    const el = list.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages.length, busy, problem, keyboard]);

  // A screen left mid-answer comes back ready to ask again, not stuck waiting.
  useEffect(() => () => setBusy(false), []);

  const trends = useMemo(
    () => (sessions && today ? liftTrends(sessions, exerciseInfo, today, 90, 40) : []),
    [sessions, exerciseInfo, today],
  );
  const ready = sessions !== undefined && food !== undefined && Boolean(data && day && today);

  async function put(conversation: CoachMessage[]) {
    if (!data || !day || !today) return;
    setBusy(true);
    setProblem(null);
    const context = coachContext({
      data,
      day,
      days,
      streak,
      unit,
      today,
      sessions: sessions ?? null,
      food: food ?? null,
      info: exerciseInfo,
      volumeOf,
    });
    const result = await askCoach(conversation, context);
    setBusy(false);
    if (!result.ok) {
      haptic("warning");
      setProblem(COACH_MESSAGE[result.code]);
      return;
    }
    haptic("light");
    setMessages((all) => [...all, { id: uuid(), role: "coach", text: result.answer.reply, chart: result.answer.chart, targets: result.answer.targets, followUps: result.answer.followUps }]);
  }

  function send(question: string) {
    const asked = question.trim().slice(0, COACH_LIMITS.message);
    if (!asked || busy || !ready) return;
    if (!coachAllowed()) {
      setHeld(asked);
      return;
    }
    const next = [...messages, { id: uuid(), role: "user" as const, text: asked }];
    setMessages(next);
    setText("");
    void put(next);
  }

  // A question handed over from another screen is asked as soon as the numbers are in.
  const handed = useRef<string | null>(null);
  useEffect(() => {
    handed.current = takeQuestion() ?? handed.current;
  }, []);
  useEffect(() => {
    if (!ready || !handed.current) return;
    const question = handed.current;
    handed.current = null;
    const timer = setTimeout(() => send(question), 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- asked once, when the numbers arrive
  }, [ready]);

  const decide = (id: string, decided: "set" | "ignored") =>
    setMessages((all) => all.map((m) => (m.id === id ? { ...m, decided } : m)));

  async function accept(id: string, targets: CoachTargets) {
    haptic("success");
    const saved = await updateProfile({
      calorie_target: targets.calories,
      protein_target_g: targets.protein,
      carbs_target_g: targets.carbs,
      fat_target_g: targets.fat,
    });
    if (saved) {
      decide(id, "set");
      toast({ title: "Daily targets updated" });
    }
  }

  const last = messages[messages.length - 1];
  const waitingOnCoach = last?.role === "user" && !busy;
  const topLift = trends[0]?.name;
  const starters = [
    "How is my week going?",
    topLift ? `How is my ${topLift} moving?` : "What should I train next?",
    "What should I eat to hit my protein today?",
    "Is my calorie target right for my goal?",
  ];

  return (
    <>
      <Top
        onBack={onBack}
        onNew={
          messages.length > 0
            ? () => {
                setMessages([]);
                setProblem(null);
              }
            : undefined
        }
      />

      <div ref={list} className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 pb-4 pt-2">
        {messages.length === 0 ? (
          <div className="flex min-h-full flex-col justify-end gap-5 pb-2">
            <div className="space-y-2 px-1">
              <span className="grid size-11 place-items-center rounded-full bg-fill text-[var(--color-signal)]" aria-hidden="true">
                <Sparkles className="size-5" />
              </span>
              <p className="text-title2 font-bold tracking-[-0.025em]">Ask about your training, food or progress.</p>
              <p className="text-callout text-ink-2">
                Answers come from what you&apos;ve logged, and nothing in your plan changes unless you say so.
              </p>
            </div>
            <ul className="space-y-2">
              {starters.map((question) => (
                <li key={question}>
                  <button
                    type="button"
                    disabled={!ready || busy}
                    onClick={() => send(question)}
                    className="pressable w-full rounded-[18px] border border-line bg-fill px-4 py-3.5 text-left text-callout font-medium disabled:opacity-50"
                  >
                    {question}
                  </button>
                </li>
              ))}
              <li>
                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new Event(REVIEW_ASKED))}
                  className="pressable flex w-full items-center gap-3 rounded-[18px] border border-line bg-fill px-4 py-3.5 text-left text-callout font-medium"
                >
                  <CalendarRange className="size-[18px] shrink-0 text-ink-2" aria-hidden="true" />
                  Your month in review
                </button>
              </li>
            </ul>
          </div>
        ) : (
          messages.map((message, i) =>
            message.role === "user" ? (
              <p key={message.id} className="ml-auto w-fit max-w-[85%] whitespace-pre-wrap rounded-[20px] rounded-br-[6px] bg-fill-strong px-4 py-2.5 text-body [overflow-wrap:anywhere]">
                {message.text}
              </p>
            ) : (
              <div key={message.id} className="max-w-[94%] space-y-3">
                <p className="whitespace-pre-wrap text-body leading-[1.5] [overflow-wrap:anywhere]">{message.text}</p>
                {message.chart ? <LiftChart name={message.chart} trends={trends} unit={unit} /> : null}
                {message.targets ? (
                  <TargetsCard
                    targets={message.targets}
                    decided={message.decided}
                    current={
                      data
                        ? {
                            calories: data.profile.calorie_target,
                            protein: data.profile.protein_target_g,
                            carbs: data.profile.carbs_target_g,
                            fat: data.profile.fat_target_g,
                          }
                        : null
                    }
                    onSet={() => void accept(message.id, message.targets!)}
                    onIgnore={() => decide(message.id, "ignored")}
                  />
                ) : null}
                {i === messages.length - 1 && !busy && message.followUps && message.followUps.length > 0 ? (
                  <ul className="flex flex-wrap gap-2 pt-1">
                    {message.followUps.map((question) => (
                      <li key={question}>
                        <button
                          type="button"
                          onClick={() => send(question)}
                          className="pressable rounded-full border border-line bg-fill px-3.5 py-2 text-left text-caption font-medium"
                        >
                          {question}
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ),
          )
        )}

        {busy ? (
          <p className="flex items-center gap-2.5 text-callout text-ink-2" role="status">
            <Spinner />
            Looking at your numbers
          </p>
        ) : null}
        {problem ? (
          <div className="space-y-2 rounded-[18px] border border-line bg-fill px-4 py-3" role="alert">
            <p className="text-callout text-ink-2">{problem}</p>
            {waitingOnCoach ? (
              <Button size="sm" onClick={() => void put(messages)}>
                <RotateCw className="size-4" aria-hidden="true" />
                Ask again
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      <div
        className="space-y-1.5 border-t border-line bg-base px-4 pt-3 transition-[padding] duration-200"
        style={{ paddingBottom: keyboard > 0 ? keyboard + 10 : "calc(env(safe-area-inset-bottom) + 12px)" }}
      >
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            send(text);
          }}
        >
          <textarea
            className="field max-h-32 min-h-12 flex-1 resize-none !rounded-[22px] !py-3 [field-sizing:content]"
            rows={1}
            maxLength={COACH_LIMITS.message}
            placeholder="Ask your coach"
            aria-label="Your question for the coach"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send(text);
              }
            }}
            enterKeyHint="send"
          />
          <button
            type="submit"
            aria-label="Send"
            disabled={!text.trim() || busy || !ready}
            className="pressable grid size-12 shrink-0 place-items-center rounded-full bg-cta text-on-cta disabled:opacity-40"
          >
            <ArrowUp className="size-5" strokeWidth={2.4} aria-hidden="true" />
          </button>
        </form>
        {keyboard === 0 ? <p className="text-center text-[0.6875rem] leading-4 text-ink-3">A guide from your logged numbers, not medical advice.</p> : null}
      </div>

      <Sheet open={held !== null} onClose={() => setHeld(null)} title="The coach uses AI">
        <div className="space-y-4">
          <p className="text-callout text-ink-2">
            To answer, RepHold sends your question and a summary of what you&apos;ve logged to Anthropic&apos;s Claude AI.
          </p>
          <ul className="space-y-2 text-callout text-ink-2">
            <li>The summary is your targets, food totals, workouts, lifts and body weight.</li>
            <li>Not your name, email or photos.</li>
            <li>Anthropic doesn&apos;t use it to train its AI.</li>
            <li>The conversation is kept on this phone only.</li>
          </ul>
          <div className="space-y-2">
            <Button
              variant="primary"
              size="lg"
              className="w-full"
              onClick={() => {
                const question = held;
                allowCoach();
                setHeld(null);
                if (question) send(question);
              }}
            >
              Allow the coach
            </Button>
            <Button variant="ghost" className="w-full" onClick={() => setHeld(null)}>
              Not now
            </Button>
          </div>
          <p className="text-center text-caption text-ink-3">
            Asked once. More in the{" "}
            <Link href="/privacy" className="font-semibold text-ink-2 underline underline-offset-2">
              Privacy Policy
            </Link>
            .
          </p>
        </div>
      </Sheet>
    </>
  );
}

/** One lift's line over the last 90 days, under the answer that talks about it. */
function LiftChart({ name, trends, unit }: { name: string; trends: LiftTrend[]; unit: Unit }) {
  const trend = trends.find((t) => t.name.toLowerCase() === name.toLowerCase());
  if (!trend || trend.points.length < 2) return null;
  const show = (value: number) => (trend.kind === "weight" ? Math.round(fromKg(value, unit) * 10) / 10 : Math.round(value));
  const what = trend.kind === "weight" ? `estimated one-rep max, ${unit}` : trend.kind === "hold" ? "longest hold, seconds" : "most reps in a set";
  const values = trend.points.map((p) => p.value);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const W = 300;
  const H = 84;
  const x = (i: number) => 6 + (i / (values.length - 1)) * (W - 12);
  const y = (v: number) => (high === low ? H / 2 : 8 + (1 - (v - low) / (high - low)) * (H - 16));
  const first = trend.points[0];
  const latest = trend.points[trend.points.length - 1];

  return (
    <figure className="space-y-2 rounded-[20px] border border-line bg-fill p-4">
      <figcaption className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 truncate text-callout font-semibold">{trend.name}</span>
        <span className="num shrink-0 text-callout font-semibold">
          {show(first.value)} <span className="text-ink-2">to</span> {show(latest.value)}
        </span>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-[84px] w-full" role="img" aria-label={`${trend.name}, ${what}: ${show(first.value)} on ${formatDayMonth(first.date)} to ${show(latest.value)} on ${formatDayMonth(latest.date)}`}>
        <polyline
          points={values.map((v, i) => `${x(i)},${y(v)}`).join(" ")}
          fill="none"
          stroke="var(--color-signal)"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {values.map((v, i) => (
          <circle key={i} cx={x(i)} cy={y(v)} r={i === values.length - 1 ? 4 : 2.5} fill={i === values.length - 1 ? "var(--color-signal)" : "var(--color-base)"} stroke="var(--color-signal)" strokeWidth="1.5" />
        ))}
      </svg>
      <p className="num flex justify-between text-caption text-ink-2">
        <span>{formatDayMonth(first.date)}</span>
        <span>{what}</span>
        <span>{formatDayMonth(latest.date)}</span>
      </p>
    </figure>
  );
}

/** New daily targets the coach suggests, as was and now. They take effect only on Set. */
function TargetsCard({
  targets,
  current,
  decided,
  onSet,
  onIgnore,
}: {
  targets: CoachTargets;
  current: { calories: number | null; protein: number; carbs: number | null; fat: number | null } | null;
  decided?: "set" | "ignored";
  onSet: () => void;
  onIgnore: () => void;
}) {
  const rows = [
    { label: "Calories", was: current?.calories ?? null, now: targets.calories, unit: "kcal" },
    { label: "Protein", was: current?.protein ?? null, now: targets.protein, unit: "g" },
    { label: "Carbs", was: current?.carbs ?? null, now: targets.carbs, unit: "g" },
    { label: "Fat", was: current?.fat ?? null, now: targets.fat, unit: "g" },
  ];
  return (
    <div className="space-y-3 rounded-[20px] border border-line bg-fill p-4">
      <div>
        <p className="text-callout font-semibold">Suggested daily targets</p>
        {targets.reason ? <p className="text-caption text-ink-2">{targets.reason}</p> : null}
      </div>
      <dl className="divide-y divide-line">
        {rows.map((row) => (
          <div key={row.label} className="flex items-baseline justify-between gap-3 py-2">
            <dt className="text-callout text-ink-2">{row.label}</dt>
            <dd className="num text-callout font-semibold">
              {!decided && row.was !== null && row.was !== row.now ? <span className="font-normal text-ink-3">{row.was} to </span> : null}
              {row.now} <span className="font-normal text-ink-2">{row.unit}</span>
            </dd>
          </div>
        ))}
      </dl>
      {decided ? (
        <p className={cn("flex items-center gap-2 text-callout font-medium", decided === "set" ? "text-ink" : "text-ink-2")}>
          {decided === "set" ? <Check className="size-4 text-[var(--color-signal)]" strokeWidth={3} aria-hidden="true" /> : null}
          {decided === "set" ? "Set as your daily targets" : "Left as they were"}
        </p>
      ) : (
        <div className="flex gap-2">
          <Button variant="primary" className="flex-1" onClick={onSet}>
            Set
          </Button>
          <Button className="flex-1" onClick={onIgnore}>
            Not now
          </Button>
        </div>
      )}
    </div>
  );
}
