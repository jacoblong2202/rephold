"use client";

import { ChevronRight, Dumbbell, ListChecks, LogOut, Scale, Target, Users, type LucideProps } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ComponentType } from "react";
import { Button } from "@/components/ui/Button";
import { FieldLabel, Segmented, ToggleRow } from "@/components/ui/controls";
import { GoalsSheet } from "@/components/diet/MacroGoals";
import { ErrorState, PageHeader, Screen, SectionLabel, Skeleton } from "@/components/ui/primitives";
import { Sheet } from "@/components/ui/Sheet";
import { ProfileCard } from "@/components/you/ProfileCard";
import {
  askPhoneForReminders,
  REMINDER_REPLY,
  saveReminderSettings,
  useInPhoneApp,
  useReminderSettings,
} from "@/lib/reminders";
import { seedSampleData } from "@/lib/seed";
import { useStore } from "@/lib/store";
import { setTourDue } from "@/lib/tour";
import { formatBodyWeight } from "@/lib/weight";
import { DeleteAccount } from "./DeleteAccount";
import { ExportData } from "./ExportData";
import { Feedback } from "./Feedback";

const IS_DEV = process.env.NODE_ENV === "development";

export function SettingsScreen() {
  const { status, data, today, streak, unit, reload, updateProfile, signOut, pending, supabase, toast } = useStore();
  const [signingOut, setSigningOut] = useState(false);
  // Sign-out stopped because changes on this phone couldn't be sent.
  const [unsent, setUnsent] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [confirmSeed, setConfirmSeed] = useState(false);
  const [goals, setGoals] = useState(false);

  if (status === "error") {
    return (
      <Screen>
        <PageHeader title="Profile" />
        <ErrorState onRetry={reload} />
      </Screen>
    );
  }

  if (status === "loading" || !data || !today) {
    return (
      <Screen>
        <PageHeader title="Profile" />
        <div role="status" aria-label="Loading settings" className="space-y-3">
          <Skeleton className="h-[150px] w-full !rounded-card" />
          <Skeleton className="h-[130px] w-full !rounded-card" />
          <Skeleton className="h-[60px] w-full !rounded-card" />
        </div>
      </Screen>
    );
  }

  async function loadSample() {
    if (!data || !today) return;
    setSeeding(true);
    try {
      await seedSampleData(supabase, data.userId, today);
      await reload();
      toast({ title: "Sample data loaded" });
    } catch {
      toast({ title: "Couldn't load sample data. Try again." });
    } finally {
      setSeeding(false);
      setConfirmSeed(false);
    }
  }

  const { profile } = data;
  const trainingDays = new Set(data.workouts.flatMap((w) => w.weekdays)).size;
  const activeHabits = data.habits.filter((h) => h.active).length;

  return (
    <Screen>
      <PageHeader title="Profile" />

      <ProfileCard profile={data.profile} streak={streak} />
      <p className="truncate px-1 text-callout text-ink-2">Signed in as {data.email}</p>

      <SectionLabel>Goals and plan</SectionLabel>
      <nav className="material divide-y divide-line" aria-label="Goals and plan">
        <PlanRow
          icon={Target}
          label="Daily targets"
          note={
            profile.calorie_target === null
              ? `${profile.protein_target_g} g protein`
              : `${profile.calorie_target.toLocaleString("en-GB")} kcal · ${profile.protein_target_g} g protein`
          }
          onClick={() => setGoals(true)}
        />
        <PlanRow
          icon={Scale}
          label="Goal weight"
          note={profile.goal_weight_kg === null ? "Not set" : formatBodyWeight(Number(profile.goal_weight_kg), unit)}
          href="/weight"
        />
        <PlanRow
          icon={Dumbbell}
          label="Training plan"
          note={
            data.workouts.length === 0
              ? "No workouts yet"
              : `${data.workouts.length} workout${data.workouts.length === 1 ? "" : "s"} · ${trainingDays} day${trainingDays === 1 ? "" : "s"} a week`
          }
          href="/training"
        />
        <PlanRow
          icon={ListChecks}
          label="Habits"
          note={activeHabits === 0 ? "None yet" : `${activeHabits} to keep`}
          href="/habits"
        />
      </nav>

      <SectionLabel>Invite friends</SectionLabel>
      <nav className="material" aria-label="Invite friends">
        <PlanRow icon={Users} label="Invite someone to your group" note="They see your streak, never your food" href="/social" />
      </nav>

      <SectionLabel>Weight unit</SectionLabel>
      <section className="material space-y-2.5 p-4">
        <Segmented
          label="Weight unit"
          value={unit}
          onChange={(next) => void updateProfile({ unit: next })}
          options={[
            { value: "kg", label: "Kilograms" },
            { value: "lb", label: "Pounds" },
          ]}
        />
        <p className="px-1 text-caption text-ink-3">
          Changes how weights are shown and entered. Your history converts automatically.
        </p>
      </section>

      <SectionLabel>Reminders</SectionLabel>
      <Reminders />

      <SectionLabel>Help</SectionLabel>
      <Link
        href="/"
        onClick={() => setTourDue(true)}
        className="material pressable flex min-h-[64px] items-center gap-3 px-4 py-3"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-body font-semibold">Show the tutorial</span>
          <span className="block text-caption text-ink-2">A short walk through every tab.</span>
        </span>
        <ChevronRight className="size-5 shrink-0 text-ink-3" aria-hidden="true" />
      </Link>
      <Link
        href="/onboarding?preview=1"
        className="material pressable flex min-h-[64px] items-center gap-3 px-4 py-3"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-body font-semibold">Replay the setup screens</span>
          <span className="block text-caption text-ink-2">Walk the setup screens again. Nothing is saved or changed.</span>
        </span>
        <ChevronRight className="size-5 shrink-0 text-ink-3" aria-hidden="true" />
      </Link>

      <Feedback />

      <ExportData />

      <SectionLabel>About</SectionLabel>
      <nav className="material divide-y divide-line" aria-label="About">
        {[
          { href: "/privacy", label: "Privacy Policy" },
          { href: "/terms", label: "Terms" },
          { href: "/credits", label: "Credits" },
        ].map((page) => (
          <Link key={page.href} href={page.href} className="pressable flex min-h-[56px] items-center gap-3 px-4">
            <span className="flex-1 text-body font-semibold">{page.label}</span>
            <ChevronRight className="size-5 shrink-0 text-ink-3" aria-hidden="true" />
          </Link>
        ))}
      </nav>

      {IS_DEV ? (
        <section className="material space-y-3 p-4">
          <div>
            <p className="text-headline font-semibold">Sample data</p>
            <p className="text-callout text-ink-2">
              Development only. Replaces everything in this account with five weeks of realistic history.
            </p>
          </div>
          {confirmSeed ? (
            <div className="flex gap-2">
              <Button variant="danger" size="sm" className="flex-1" onClick={loadSample} loading={seeding}>
                Replace my data
              </Button>
              <Button variant="ghost" size="sm" className="flex-1" onClick={() => setConfirmSeed(false)} disabled={seeding}>
                Cancel
              </Button>
            </div>
          ) : (
            <Button size="sm" onClick={() => setConfirmSeed(true)}>
              Load sample data
            </Button>
          )}
        </section>
      ) : null}

      <div className="pt-4">
        <Button
          className="w-full"
          loading={signingOut}
          onClick={() => {
            setSigningOut(true);
            void signOut().then((out) => {
              if (out) return;
              setSigningOut(false);
              setUnsent(true);
            });
          }}
        >
          {!signingOut ? <LogOut className="size-[18px]" aria-hidden="true" /> : null}
          Sign out
        </Button>
      </div>
      <DeleteAccount />
      <GoalsSheet open={goals} onClose={() => setGoals(false)} />
      <Sheet open={unsent} onClose={() => setUnsent(false)} title="Not everything is saved yet">
        <div className="space-y-4">
          <p className="text-callout text-ink-2">
            {pending === 1 ? "1 change is" : `${pending} changes are`} still on this phone, waiting for a connection.
            Signing out now would lose {pending === 1 ? "it" : "them"}.
          </p>
          <div className="space-y-2">
            <Button variant="primary" size="lg" className="w-full" onClick={() => setUnsent(false)}>
              Stay signed in
            </Button>
            <Button
              variant="danger"
              className="w-full"
              onClick={() => {
                setUnsent(false);
                setSigningOut(true);
                void signOut(true);
              }}
            >
              Sign out and lose {pending === 1 ? "it" : "them"}
            </Button>
          </div>
        </div>
      </Sheet>
    </Screen>
  );
}

/** One line of the plan: what it is, where it stands now, and the way in to change it. */
function PlanRow({
  icon: Icon,
  label,
  note,
  href,
  onClick,
}: {
  icon: ComponentType<LucideProps>;
  label: string;
  note: string;
  href?: string;
  onClick?: () => void;
}) {
  const inner = (
    <>
      <Icon className="size-5 shrink-0 text-ink-2" strokeWidth={1.8} aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className="block text-body font-semibold">{label}</span>
        <span className="block truncate text-caption text-ink-2">{note}</span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-ink-3" aria-hidden="true" />
    </>
  );
  const classes = "pressable flex min-h-[60px] w-full items-center gap-3 px-4 py-2.5 text-left";
  return href ? (
    <Link href={href} className={classes}>
      {inner}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={classes}>
      {inner}
    </button>
  );
}

/** Reminders are set by the phone app, so this is a note anywhere else. */
function Reminders() {
  const inPhoneApp = useInPhoneApp();
  const settings = useReminderSettings();
  // What the phone last said about notifications. Null until it answers.
  const [allowed, setAllowed] = useState<boolean | null>(null);
  // Waiting on the phone's answer to switching reminders on.
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    if (!inPhoneApp) return;
    const onReply = (event: Event) => {
      const detail = (event as CustomEvent<{ allowed?: unknown }>).detail;
      setAllowed(detail?.allowed === true);
    };
    window.addEventListener(REMINDER_REPLY, onReply);
    askPhoneForReminders(false);
    return () => window.removeEventListener(REMINDER_REPLY, onReply);
  }, [inPhoneApp]);

  // The switch goes on once the phone says yes.
  useEffect(() => {
    if (!asking || allowed === null) return;
    const timer = setTimeout(() => {
      setAsking(false);
      if (allowed) saveReminderSettings({ ...settings, on: true });
    }, 0);
    return () => clearTimeout(timer);
  }, [asking, allowed, settings]);

  if (!inPhoneApp) {
    return (
      <section className="material p-4">
        <p className="text-callout text-ink-2">
          Reminders are set by the RepHold phone app. Open RepHold there to switch them on.
        </p>
      </section>
    );
  }

  const time = (key: "morning" | "evening", label: string) => (
    <div>
      <FieldLabel htmlFor={`reminder-${key}`}>{label}</FieldLabel>
      <input
        id={`reminder-${key}`}
        type="time"
        className="field num"
        value={settings[key]}
        onChange={(e) => {
          if (e.target.value) saveReminderSettings({ ...settings, [key]: e.target.value });
        }}
      />
    </div>
  );

  return (
    <section className="material space-y-3 p-4">
      <ToggleRow
        label="Daily reminders"
        hint="What's due in the morning, and what's still open in the evening."
        checked={settings.on}
        onChange={(next) => {
          if (!next) return saveReminderSettings({ ...settings, on: false });
          setAllowed(null);
          setAsking(true);
          askPhoneForReminders(true);
        }}
      />
      {settings.on ? <div className="grid grid-cols-2 gap-3">
          {time("morning", "Morning")}
          {time("evening", "Evening")}
        </div> : null}
      {allowed === false ? (
        <p className="px-1 text-callout text-ink-2" role="status">
          Notifications are switched off for this app. Allow them in your phone&apos;s settings, then switch
          them on here.
        </p>
      ) : settings.on ? (
        <p className="px-1 text-caption text-ink-3">
          Set for the next two weeks each time you open the app. A day that already counts gets no evening one.
        </p>
      ) : null}
      <ToggleRow
        label="Rest timer alert"
        hint="Sounds when a rest is over and your phone is locked or you're in another app."
        checked={settings.rest && allowed === true}
        onChange={(next) => {
          saveReminderSettings({ ...settings, rest: next });
          if (next) askPhoneForReminders(true);
        }}
      />
    </section>
  );
}
