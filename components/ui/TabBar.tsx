"use client";

import { motion } from "framer-motion";
import { ChartNoAxesColumn, House, Plus, UserRound, Users, type LucideProps } from "lucide-react";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ComponentType } from "react";
import { cn } from "@/lib/cn";
import { haptic } from "@/lib/haptics";
import { isLaunching } from "@/lib/launch";
import { useStore } from "@/lib/store";
import { WeightLogSheet } from "@/components/weight/WeightLogSheet";
import { PlusSheet } from "./PlusSheet";

/** `at` is the tab's place in the pill. */
const TABS = [
  { href: "/", label: "Home", icon: House, at: 0 },
  { href: "/progress", label: "Progress", icon: ChartNoAxesColumn, at: 1 },
  { href: "/social", label: "Social", icon: Users, at: 2 },
  { href: "/settings", label: "Profile", icon: UserRound, at: 3 },
] as const;

/** How long a tapped tab may wait for its page before the app says why. */
const SLOW_MS = 4000;
/** How long the bar goes on showing a tapped tab whose page never came. */
const GIVE_UP_MS = 6000;

/**
 * A tab's icon. The page is nearly always ready and opens at once. When it has to be
 * fetched, the icon breathes so the tap is seen to have landed, and a long wait is explained.
 */
function TabIcon({ icon: Icon, active }: { icon: ComponentType<LucideProps>; active: boolean }) {
  const { pending } = useLinkStatus();
  const { toast } = useStore();

  useEffect(() => {
    if (!pending) return;
    const timer = window.setTimeout(() => toast({ title: "Still connecting. Check your signal." }), SLOW_MS);
    return () => window.clearTimeout(timer);
  }, [pending, toast]);

  return (
    <span className={cn(pending && "waiting text-accent")}>
      <Icon
        // A quick pop: the bar answers the tap, it doesn't perform.
        className={cn("size-5", active && "pop-in [animation-duration:220ms]")}
        strokeWidth={active ? 2.1 : 1.8}
        aria-hidden="true"
      />
    </span>
  );
}

/**
 * Floating glass capsule with the four tabs, and the plus button beside it on its own. The selected
 * tab sits on a soft pill; the plus is the one white thing down here, because logging is what it is for.
 *
 * The bar answers the tap itself, not the page: the pill and the icon move the moment a tab
 * is tapped, before the page has swapped. The pill is one element slid by a CSS transform,
 * so it keeps moving smoothly while the new page is being drawn.
 */
export function TabBar() {
  const pathname = usePathname();
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  const [logging, setLogging] = useState(false);
  const [weighing, setWeighing] = useState(false);
  // The tab just tapped, and the page it was tapped from. It counts until the page changes.
  const [picked, setPicked] = useState<{ href: string; from: string } | null>(null);
  const shown = picked && picked.from === pathname ? picked.href : (TABS.find((t) => isActive(t.href))?.href ?? null);
  const index = TABS.find((t) => t.href === shown)?.at ?? -1;

  // A page that never arrives hands the bar back to the page that is really showing.
  useEffect(() => {
    if (!picked) return;
    const timer = window.setTimeout(() => setPicked(null), GIVE_UP_MS);
    return () => window.clearTimeout(timer);
  }, [picked]);

  return (
    <>
    {/* The page melts into the base colour behind the bar, so nothing reads through the glass edge. */}
    <motion.div
      aria-hidden="true"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3 }}
      className="pointer-events-none fixed inset-x-0 bottom-0 z-30 mx-auto h-[150px] w-full max-w-[430px] bg-gradient-to-t from-base from-[28%] to-transparent"
    />
    <motion.nav
      aria-label="Main"
      data-bottom-bar=""
      initial={{ y: 110 }}
      animate={{ y: 0 }}
      exit={{ y: 110 }}
      // On opening the app it follows the page in, a beat behind.
      transition={{ type: "spring", stiffness: 420, damping: 40, delay: isLaunching() ? 0.42 : 0 }}
      className="pointer-events-none fixed inset-x-0 z-40 mx-auto flex w-full max-w-[430px] items-center gap-2 px-4"
      style={{ bottom: "var(--float-bottom)" }}
    >
      <ul data-tour="tabs" className="glass pointer-events-auto relative grid min-w-0 flex-1 grid-cols-4 gap-0.5 rounded-full p-1">
        {/* The pill: one tab wide, slid along by its own width plus the gap. */}
        <li
          role="presentation"
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-y-1 left-1 rounded-full bg-white/[0.14]",
            "transition-[transform,opacity] duration-[260ms] ease-out-quint will-change-transform motion-reduce:transition-none",
            index < 0 && "opacity-0",
          )}
          style={{
            width: "calc((100% - 8px - 6px) / 4)",
            transform: `translateX(calc(${Math.max(index, 0)} * (100% + 2px)))`,
          }}
        />
        {TABS.map(({ href, label, icon, at }) => {
          const active = href === shown;
          return (
            <li key={href} className="relative row-start-1" style={{ gridColumnStart: at + 1 }}>
              <Link
                href={href}
                aria-current={isActive(href) ? "page" : undefined}
                onClick={() => {
                  if (active) return;
                  haptic("selection");
                  setPicked({ href, from: pathname });
                }}
                className={cn(
                  "pressable relative z-10 flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-full",
                  active ? "text-ink" : "text-ink-2",
                )}
              >
                <TabIcon icon={icon} active={active} />
                <span className="text-xs font-semibold leading-none">{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        aria-label="Log food, a workout, a habit or your weight"
        aria-haspopup="dialog"
        onClick={() => {
          haptic("medium");
          setLogging(true);
        }}
        className="pressable pointer-events-auto grid size-[58px] shrink-0 place-items-center rounded-full bg-cta text-on-cta shadow-[0_16px_40px_rgb(0_0_0/0.45)]"
      >
        <Plus className="size-[26px]" strokeWidth={2.2} aria-hidden="true" />
      </button>
    </motion.nav>
    <PlusSheet open={logging} onClose={() => setLogging(false)} onWeight={() => setWeighing(true)} />
    <WeightLogSheet open={weighing} onClose={() => setWeighing(false)} />
    </>
  );
}
