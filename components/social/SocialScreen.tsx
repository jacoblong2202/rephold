"use client";

import { Copy, Plus, Share, UserPlus, Users } from "@/components/ui/icons";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { PartnerScreen } from "@/components/social/PartnerScreen";
import { Button, IconButton } from "@/components/ui/Button";
import { FieldLabel, Segmented } from "@/components/ui/controls";
import { ErrorState, PageHeader, Screen, Skeleton } from "@/components/ui/primitives";
import { Sheet } from "@/components/ui/Sheet";
import { cn } from "@/lib/cn";
import { haptic } from "@/lib/haptics";
import { GROUP_PROBLEM, ordinal, rank, shownCode, type Group, type Standing } from "@/lib/social";
import { useStore } from "@/lib/store";

type Asking = "new" | "join" | "invite" | "leave" | null;

type Tab = "partner" | "groups";

/** The side of Social last looked at, kept while the app stays open. */
let lastTab: Tab = "partner";

/** Social: one partner, who sees everything, and groups, which see only how the week is going. */
export function SocialScreen() {
  const [tab, setTab] = useState<Tab>(lastTab);
  const tabs = (
    <Segmented
      label="Partner or groups"
      value={tab}
      options={[
        { value: "partner", label: "Partner" },
        { value: "groups", label: "Groups" },
      ]}
      onChange={(next) => {
        lastTab = next;
        setTab(next);
      }}
    />
  );
  return tab === "partner" ? <PartnerScreen tabs={tabs} /> : <GroupsScreen tabs={tabs} />;
}

/**
 * The groups a person is in, and each group's week as a table. Everyone has their own plan,
 * so the table ranks on the share of days that counted against it.
 */
function GroupsScreen({ tabs }: { tabs: ReactNode }) {
  const pathname = usePathname();
  const { status, data, today, supabase, toast, reload } = useStore();
  const userId = data?.userId;
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [tables, setTables] = useState<Record<string, Standing[]>>({});
  const [failed, setFailed] = useState(false);
  const [asking, setAsking] = useState<Asking>(null);

  const group = groups?.find((g) => g.id === picked) ?? groups?.[0] ?? null;
  const groupId = group?.id;

  const fetchGroups = useCallback(async () => (await supabase.rpc("my_groups")).data, [supabase]);
  const fetchTable = useCallback(
    async (id: string, date: string) => (await supabase.rpc("group_table", { p_group: id, p_today: date })).data,
    [supabase],
  );
  const showGroups = useCallback((rows: Group[] | null) => {
    setFailed(rows === null);
    if (rows) setGroups(rows);
  }, []);
  const showTable = useCallback((id: string, rows: Parameters<typeof rank>[0] | null) => {
    setFailed(rows === null);
    if (rows) setTables((all) => ({ ...all, [id]: rank(rows) }));
  }, []);
  const loadGroups = useCallback(async () => showGroups(await fetchGroups()), [fetchGroups, showGroups]);

  // Read again each time the tab is opened, so the table is never a visit old.
  const here = pathname === "/social";
  useEffect(() => {
    if (!userId || !here) return;
    let live = true;
    void fetchGroups().then((rows) => {
      if (live) showGroups(rows);
    });
    return () => {
      live = false;
    };
  }, [userId, here, fetchGroups, showGroups]);
  useEffect(() => {
    if (!userId || !here || !groupId || !today) return;
    let live = true;
    void fetchTable(groupId, today).then((rows) => {
      if (live) showTable(groupId, rows);
    });
    return () => {
      live = false;
    };
  }, [userId, here, groupId, today, fetchTable, showTable]);

  const retry = () => {
    void reload();
    void loadGroups();
    if (groupId && today) void fetchTable(groupId, today).then((rows) => showTable(groupId, rows));
  };

  if (status === "error" || (failed && groups === null)) {
    return (
      <Screen>
        <PageHeader title="Social" />
        {tabs}
        <ErrorState title="Couldn't load your groups" onRetry={retry} />
      </Screen>
    );
  }

  if (status === "loading" || !data || !today || groups === null) {
    return (
      <Screen>
        <PageHeader title="Social" />
        {tabs}
        <div role="status" aria-label="Loading your groups" className="space-y-3">
          <Skeleton className="h-11 w-2/3 !rounded-full" />
          <Skeleton className="h-[300px] w-full !rounded-[24px]" />
          <Skeleton className="h-[120px] w-full !rounded-[24px]" />
        </div>
      </Screen>
    );
  }

  const joined = async (id: string) => {
    setAsking(null);
    setPicked(id);
    await loadGroups();
  };

  const sheets = (
    <>
      <Sheet open={asking === "new"} onClose={() => setAsking(null)} title="Start a group">
        {asking === "new" ? <NewGroup onDone={joined} /> : null}
      </Sheet>
      <Sheet open={asking === "join"} onClose={() => setAsking(null)} title="Join with a code">
        {asking === "join" ? <JoinGroup onDone={joined} /> : null}
      </Sheet>
      <Sheet open={asking === "invite" && Boolean(group)} onClose={() => setAsking(null)} title="Invite someone">
        {asking === "invite" && group ? <Invite group={group} /> : null}
      </Sheet>
      <Sheet open={asking === "leave" && Boolean(group)} onClose={() => setAsking(null)} title="Leave this group?">
        {group ? (
          <div className="space-y-4">
            <p className="text-callout text-ink-2">
              {group.members === 1
                ? `You're the only one in ${group.name}, so leaving removes it.`
                : `The others in ${group.name} stop seeing your week, and you stop seeing theirs.`}
            </p>
            <div className="flex flex-col gap-2">
              <Button
                variant="danger"
                onClick={async () => {
                  const { id, name } = group;
                  setAsking(null);
                  const res = await supabase.rpc("leave_group", { p_group: id });
                  if (res.error) return toast({ title: "Couldn't leave. Check your connection." });
                  haptic("warning");
                  setPicked(null);
                  await loadGroups();
                  toast({ title: `You left ${name}` });
                }}
              >
                Leave group
              </Button>
              <Button variant="ghost" onClick={() => setAsking(null)}>
                Stay
              </Button>
            </div>
          </div>
        ) : null}
      </Sheet>
    </>
  );

  if (!group) {
    return (
      <Screen>
        <PageHeader title="Social" />
        {tabs}
        <section className="pane flex flex-col gap-4 !p-5">
          <span className="grid size-12 place-items-center rounded-full bg-fill-strong" aria-hidden="true">
            <Users className="size-6" strokeWidth={1.8} />
          </span>
          <div className="space-y-1.5">
            <h2 className="text-title2 font-bold tracking-[-0.02em]">Keep each other going</h2>
            <p className="text-callout text-ink-2">
              Start a group with a few friends and see how everyone&apos;s week is going. Each person is
              scored against their own plan, so different goals compare fairly.
            </p>
          </div>
          <ul className="space-y-1.5 text-callout text-ink-2">
            <li>
              <span className="font-semibold text-ink">They see:</span> your name and photo, your streak, how many
              days counted this week and how many workouts you finished.
            </li>
            <li>
              <span className="font-semibold text-ink">They never see:</span> your weight, your food or your lifts.
            </li>
          </ul>
          <div className="flex flex-col gap-2 pt-1">
            <Button variant="primary" size="lg" onClick={() => setAsking("new")}>
              Start a group
            </Button>
            <Button onClick={() => setAsking("join")}>Join with a code</Button>
          </div>
        </section>
        {sheets}
      </Screen>
    );
  }

  const table = tables[group.id];
  const me = table?.find((r) => r.me);
  const scored = table?.filter((r) => r.pct !== null) ?? [];
  const average = scored.length ? Math.round(scored.reduce((sum, r) => sum + (r.pct ?? 0), 0) / scored.length) : null;
  const workouts = table?.reduce((sum, r) => sum + r.workouts, 0) ?? 0;
  const alone = group.members === 1;

  return (
    <Screen>
      <PageHeader
        title="Social"
        trailing={
          <IconButton label="Join a group with a code" onClick={() => setAsking("join")}>
            <UserPlus className="size-5" strokeWidth={1.8} aria-hidden="true" />
          </IconButton>
        }
      />
      {tabs}

      <div className="-mx-6 flex gap-2 overflow-x-auto px-6 [scrollbar-width:none]" role="tablist" aria-label="Your groups">
        {groups.map((g) => {
          const on = g.id === group.id;
          return (
            <button
              key={g.id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => {
                if (!on) haptic("selection");
                setPicked(g.id);
              }}
              className={cn(
                "pressable min-h-11 shrink-0 rounded-full px-4 text-callout font-semibold",
                on ? "bg-white/[0.16] text-ink" : "bg-fill text-ink-2",
              )}
            >
              {g.name}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setAsking("new")}
          className="pressable flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-fill px-4 text-callout font-semibold text-ink-2"
        >
          <Plus className="size-4" aria-hidden="true" />
          New
        </button>
      </div>

      <section className="pane !p-1.5" aria-label={`${group.name}, this week`}>
        <div className="flex min-h-11 items-center justify-between gap-3 px-2.5">
          <h2 className="eyebrow">This week</h2>
          <p className="text-caption text-ink-2">days that counted, of each plan</p>
        </div>
        {!table ? (
          failed ? (
            <p className="px-2.5 pb-3 text-callout text-ink-2">Couldn&apos;t load the table. Check your connection.</p>
          ) : (
            <div role="status" aria-label="Loading the table" className="space-y-1.5 p-1">
              {Array.from({ length: Math.min(group.members, 5) }, (_, i) => (
                <Skeleton key={i} className="h-[60px] w-full !rounded-[18px]" />
              ))}
            </div>
          )
        ) : (
          <ol>
            {table.map((r) => (
              <Row key={r.user_id} row={r} />
            ))}
          </ol>
        )}
      </section>

      {table && !alone ? (
        <section className="pane space-y-3" aria-label="You and the group">
          <h2 className="eyebrow">You and the group</h2>
          <div className="grid grid-cols-3 gap-2">
            <Tile value={me?.place ? ordinal(me.place) : "–"} label="your place" />
            <Tile value={average === null ? "–" : `${average}%`} label="group average" />
            <Tile value={String(workouts)} label={workouts === 1 ? "workout done" : "workouts done"} />
          </div>
          {me ? <Gap table={table} me={me} /> : null}
        </section>
      ) : null}

      <section className="pane space-y-3" aria-label={`Invite to ${group.name}`}>
        <h2 className="eyebrow">{alone ? "Just you so far" : `${group.members} of 12 in ${group.name}`}</h2>
        {alone ? (
          <p className="text-callout text-ink-2">
            Invite a friend. The table starts the moment they join.
          </p>
        ) : null}
        <Button
          variant={alone ? "primary" : "fill"}
          size="lg"
          className="w-full"
          disabled={group.members >= 12}
          onClick={() => setAsking("invite")}
        >
          <UserPlus className="size-5" strokeWidth={1.8} aria-hidden="true" />
          {group.members >= 12 ? "This group is full" : "Invite someone"}
        </Button>
        <button
          type="button"
          onClick={() => setAsking("leave")}
          className="pressable mx-auto block min-h-11 px-4 text-callout font-semibold text-ink-2"
        >
          Leave group
        </button>
      </section>

      {sheets}
    </Screen>
  );
}

function Face({ row }: { row: Standing }) {
  if (row.avatar) {
    // eslint-disable-next-line @next/next/no-img-element -- a tiny data URL made on the person's device
    return <img src={row.avatar} alt="" className="size-10 shrink-0 rounded-full object-cover" />;
  }
  return (
    <span
      className={cn(
        "grid size-10 shrink-0 place-items-center rounded-full font-semibold",
        row.me ? "bg-cta text-on-cta" : "bg-fill-strong text-ink",
      )}
      aria-hidden="true"
    >
      {row.shown.charAt(0).toUpperCase()}
    </span>
  );
}

function Row({ row }: { row: Standing }) {
  const detail = [
    row.streak > 0 ? `streak ${row.streak}` : "no streak",
    `${row.workouts} ${row.workouts === 1 ? "workout" : "workouts"}`,
  ].join(" · ");
  return (
    <li
      className={cn("flex min-h-[60px] items-center gap-3 rounded-[18px] px-2.5 py-2", row.me && "bg-fill")}
      aria-label={`${row.place ? `${ordinal(row.place)}: ` : ""}${row.me ? "You" : row.shown}, ${
        row.pct === null ? "nothing to count yet this week" : `${row.pct}%, ${row.days_counted} of ${row.days_due} days counted`
      }, ${detail}`}
    >
      <span className={cn("num w-4 shrink-0 text-center text-[1.125rem]", row.me ? "text-ink" : "text-ink-2")} aria-hidden="true">
        {row.place ?? "–"}
      </span>
      <Face row={row} />
      <span className="min-w-0 flex-1 space-y-1.5" aria-hidden="true">
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate text-body font-semibold leading-tight">{row.me ? "You" : row.shown}</span>
          <span className="shrink-0 text-xs text-ink-2">{detail}</span>
        </span>
        <span className="block h-1.5 overflow-hidden rounded-full bg-white/[0.12]">
          <span
            className={cn("block h-full rounded-full transition-[width] duration-700 ease-out-quint", row.me ? "bg-[var(--color-signal)]" : "bg-ink")}
            style={{ width: `${row.pct ?? 0}%` }}
          />
        </span>
      </span>
      <span className="num w-12 shrink-0 text-right text-[1.375rem]" aria-hidden="true">
        {row.pct === null ? "–" : `${row.pct}%`}
      </span>
    </li>
  );
}

function Tile({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-[14px] bg-fill px-3 py-2">
      <p className="num text-[1.5rem] leading-7">{value}</p>
      <p className="text-caption text-ink-2">{label}</p>
    </div>
  );
}

/** How far the people either side are: the one thing to act on. */
function Gap({ table, me }: { table: Standing[]; me: Standing }) {
  if (me.pct === null) return <p className="text-callout text-ink-2">Your first day that counts puts you on the table.</p>;
  const at = table.indexOf(me);
  const above = table.slice(0, at).reverse().find((r) => r.pct !== null && r.pct > (me.pct ?? 0));
  const below = table.slice(at + 1).find((r) => r.pct !== null && r.pct < (me.pct ?? 0));
  const parts = [
    above ? `${(above.pct ?? 0) - me.pct} points behind ${above.shown}` : null,
    below ? `${me.pct - (below.pct ?? 0)} ahead of ${below.shown}` : null,
  ].filter(Boolean);
  if (parts.length === 0) return <p className="text-callout text-ink-2">Level with the group so far this week.</p>;
  const line = parts.join(", ");
  return <p className="text-callout text-ink-2">{line.charAt(0).toUpperCase() + line.slice(1)}.</p>;
}

function NewGroup({ onDone }: { onDone: (id: string) => void }) {
  const { supabase } = useStore();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const text = name.trim();
    if (!text || busy) return;
    setBusy(true);
    setProblem(null);
    const res = await supabase.rpc("create_group", { p_name: text });
    setBusy(false);
    if (res.error || !res.data) {
      haptic("warning");
      return setProblem(GROUP_PROBLEM[res.error?.message ?? ""] ?? "That didn't save. Check your connection and try again.");
    }
    haptic("success");
    onDone(res.data);
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <FieldLabel htmlFor="group-name">Group name</FieldLabel>
        <input
          id="group-name"
          className="field"
          value={name}
          maxLength={30}
          placeholder="Sunday lifters"
          autoComplete="off"
          enterKeyHint="done"
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      {problem ? (
        <p role="alert" className="px-1 text-callout text-ink-2">
          {problem}
        </p>
      ) : null}
      <Button type="submit" variant="primary" size="lg" className="w-full" loading={busy} disabled={!name.trim()}>
        Start group
      </Button>
    </form>
  );
}

function JoinGroup({ onDone }: { onDone: (id: string) => void }) {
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
    const res = await supabase.rpc("join_group", { p_code: clean });
    setBusy(false);
    if (res.error) {
      haptic("warning");
      return setProblem(GROUP_PROBLEM[res.error.message] ?? "Couldn't check that code. Check your connection and try again.");
    }
    if (!res.data) {
      haptic("warning");
      return setProblem("That code isn't right, has been used, or has run out. Ask for a new one.");
    }
    haptic("success");
    onDone(res.data);
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <FieldLabel htmlFor="group-code">Invite code</FieldLabel>
        <input
          id="group-code"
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
      {problem ? (
        <p role="alert" className="px-1 text-callout text-ink-2">
          {problem}
        </p>
      ) : null}
      <Button type="submit" variant="primary" size="lg" className="w-full" loading={busy} disabled={clean.length < 8}>
        Join group
      </Button>
    </form>
  );
}

/** Makes a code when it opens, and offers it to copy or send. */
function Invite({ group }: { group: Group }) {
  const { supabase, toast } = useStore();
  const [code, setCode] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const groupId = group.id;

  useEffect(() => {
    let live = true;
    void supabase.rpc("group_invite", { p_group: groupId }).then((res) => {
      if (!live) return;
      if (res.error || !res.data) {
        setProblem(GROUP_PROBLEM[res.error?.message ?? ""] ?? "Couldn't make a code. Check your connection and try again.");
      } else setCode(res.data);
    });
    return () => {
      live = false;
    };
  }, [supabase, groupId]);

  if (problem) {
    return (
      <p role="alert" className="pb-2 text-callout text-ink-2">
        {problem}
      </p>
    );
  }

  const shown = code ? shownCode(code) : null;
  const message = `Join my group "${group.name}" on RepHold. Open Social, tap Join with a code, and enter ${shown}. It works once and runs out in 7 days.`;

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
          <p className="num select-all text-[1.75rem] tracking-[0.08em]" aria-label={`Invite code ${shown.split("").join(" ")}`}>
            {shown}
          </p>
        ) : (
          <Skeleton className="h-8 w-40" />
        )}
        <IconButton label="Copy code" onClick={copy} disabled={!shown}>
          <Copy className="size-5" strokeWidth={1.8} aria-hidden="true" />
        </IconButton>
      </div>
      <p className="px-1 text-caption text-ink-2">
        Each code lets one person into {group.name} and runs out after 7 days. They enter it on their Social tab.
      </p>
      <Button variant="primary" size="lg" className="w-full" onClick={share} disabled={!shown}>
        <Share className="size-5" strokeWidth={1.8} aria-hidden="true" />
        Share invite
      </Button>
    </div>
  );
}
