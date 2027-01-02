"use client";

import { AnimatePresence, motion, MotionConfig, useInView, useScroll, useTransform, type MotionValue } from "framer-motion";
import { ArrowDown, ArrowRight, Flame, Plus } from "@/components/ui/icons";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { LogoMark } from "@/components/ui/Logo";
import { EASE, Unfold } from "@/components/ui/motion";
import { cn } from "@/lib/cn";
import { tint } from "@/lib/habitLook";
import { useLaunch } from "@/lib/launch";
import { PAYMENTS_LIVE, PLANS } from "@/lib/purchases";
import { EmailForm } from "./EmailForm";
import { PhoneDemo } from "./PhoneDemo";
import { Solutions } from "./Solutions";

/**
 * The landing page, at /welcome. The one page that runs wider than the phone column. Same
 * materials and voice as the app: graphite, one white button, one colour for each part.
 * Things move as they arrive or when they are touched, and then they are still.
 */
const PAINS = [
  { line: "Three good weeks, then it fades.", note: "Nothing shows you it's working, so it stops feeling worth it." },
  { line: "One missed day and the week is gone.", note: "All or nothing, and a bad Tuesday makes it nothing." },
  { line: "Logging a meal takes longer than eating it.", note: "So you stop logging, and then you're guessing." },
  { line: "Three apps and a notes page to hold it together.", note: "Lifts in one, food in another, the rest in your head." },
];

const FACTS = [
  { number: "30", unit: "seconds", label: "to log a day" },
  { number: "1", unit: "log", label: "and the day counts" },
  { number: "2", unit: "freezes", label: "a week, for the days life wins" },
];

const FAQ: { q: string; a: string }[] = [
  {
    q: "Who is it for?",
    a: "People who lift and already know roughly what to do. RepHold isn't a coach. It's the thing that gets you to do it every day, in a few seconds, one-handed between sets.",
  },
  {
    q: "What makes a day count?",
    a: "Log one meal or finish one workout and the day counts, so your streak steps up. The ring on Home keeps filling as you train and hit your protein, but it never costs you the day.",
  },
  {
    q: "What happens when I miss a day?",
    a: "You're offered a freeze. It covers the day and the streak carries on. You get two a week. Nothing in the app tells you that you failed.",
  },
  {
    q: "Do I have to weigh my food?",
    a: "No. Take a photo of the plate and the calories and protein are estimated for you. It is an estimate, and it says so. You can add a detail, type a meal in, or log one you've had before with a tap.",
  },
  {
    q: "Will it give me a training plan?",
    a: "Yes. A few questions when you set up and your week is built around the days you can train. You can change any of it, or put in the plan you already follow.",
  },
  {
    q: "Is it an app I install?",
    a: "It runs in your phone's browser, and you can add it to your home screen so it opens like any other app.",
  },
  {
    q: "What does it cost?",
    a: PAYMENTS_LIVE
      ? `${PLANS.monthly.price} a month, or ${PLANS.yearly.price} a month paid yearly. Both prices are on the screen before you choose.`
      : "Nothing is being charged at the moment. When that changes, you'll see the price before anything is taken.",
  },
];

export function Landing() {
  // The splash leaves once its mark has drawn, and the page comes in under it.
  const launched = useLaunch(true);

  // The app leaves its own colour on the document. This page has none.
  useEffect(() => {
    delete document.documentElement.dataset.area;
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <div data-landing="" className="relative overflow-x-clip">
        <Nav launched={launched} />
        <main>
          <Hero launched={launched} />
          <Facts />
          <Pains />
          <section id="how" className="mx-auto w-full max-w-[1120px] scroll-mt-24 px-5 pt-24 sm:pt-32">
            <Heading eyebrow="What RepHold does about it" title="One answer for each." />
            <div className="pt-10">
              <Solutions />
            </div>
          </section>
          <Questions />
          <Join />
        </main>
        <footer className="mx-auto flex w-full max-w-[1120px] flex-wrap items-center justify-between gap-4 px-5 pb-10 pt-16 text-callout text-ink-3">
          <div className="flex items-center gap-2.5 text-ink">
            <LogoMark size={28} />
            <span className="font-bold tracking-tight">RepHold</span>
          </div>
          <p>Track every rep. Hold your streak.</p>
          <nav aria-label="Account" className="flex items-center gap-5">
            <Link href="/login" className="inline-flex min-h-11 items-center hover:text-ink">
              Sign in
            </Link>
            <Link href="/signup" className="inline-flex min-h-11 items-center hover:text-ink">
              Create an account
            </Link>
          </nav>
        </footer>
      </div>
    </MotionConfig>
  );
}

// ───────────────────────────────────────────────────────────────── nav ──

function Nav({ launched }: { launched: boolean }) {
  return (
    <motion.header
      className="fixed inset-x-0 top-0 z-40 px-4 pt-[max(env(safe-area-inset-top),12px)]"
      initial={{ y: -90 }}
      animate={{ y: launched ? 0 : -90 }}
      transition={{ type: "spring", stiffness: 380, damping: 38, delay: 0.5 }}
    >
      <div className="glass mx-auto flex w-full max-w-[1120px] items-center justify-between rounded-full py-2 pl-4 pr-2">
        <Link href="/welcome" className="flex items-center gap-2.5" aria-label="RepHold">
          <LogoMark size={30} />
          <span className="text-headline font-bold tracking-tight">RepHold</span>
        </Link>
        <nav aria-label="Main" className="flex items-center gap-1">
          <Button href="/login" variant="ghost" size="sm">
            Sign in
          </Button>
          <Button href="/signup" variant="primary" size="sm">
            Get started
          </Button>
        </nav>
      </div>
    </motion.header>
  );
}

// ──────────────────────────────────────────────────────────────── hero ──

const rise = {
  out: { opacity: 0, y: 28 },
  in: (i: number) => ({ opacity: 1, y: 0, transition: { duration: 0.76, ease: EASE, delay: 0.06 + i * 0.08 } }),
};

function Hero({ launched }: { launched: boolean }) {
  const ref = useRef<HTMLElement>(null);
  const phone = useRef<HTMLDivElement>(null);
  const seen = useInView(phone, { once: true, amount: 0.35 });
  // The phone and the chips beside it drift at different speeds as the page leaves.
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const near = useTransform(scrollYProgress, [0, 1], [0, -110]);
  const far = useTransform(scrollYProgress, [0, 1], [0, -40]);
  const state = launched ? "in" : "out";

  return (
    <section
      ref={ref}
      className="mx-auto grid w-full max-w-[1120px] items-center gap-x-10 gap-y-14 px-5 pb-8 pt-32 lg:min-h-[min(100dvh,920px)] lg:grid-cols-[1.08fr_0.92fr] lg:pt-28"
    >
      <div className="flex flex-col items-start gap-7">
        <motion.p
          variants={rise}
          custom={0}
          initial="out"
          animate={state}
          className="inline-flex items-center gap-2 rounded-full border border-line bg-fill px-3.5 py-1.5 text-caption font-semibold text-ink-2"
        >
          <Flame className="size-3.5 fill-streak/25 text-streak" aria-hidden="true" />
          For people who lift
        </motion.p>
        <motion.h1
          variants={rise}
          custom={1}
          initial="out"
          animate={state}
          className="text-[clamp(2.75rem,6.4vw,4.75rem)] font-bold leading-[0.98] tracking-[-0.035em]"
        >
          Track every rep.
          <br />
          <span className="text-ink-3">Hold your streak.</span>
        </motion.h1>
        <motion.p
          variants={rise}
          custom={2}
          initial="out"
          animate={state}
          className="max-w-[46ch] text-headline font-normal text-ink-2 sm:text-[1.25rem] sm:leading-[1.45]"
        >
          You know what to do. RepHold is how you do it every day. Training, food and body weight on one screen, logged
          in under 30 seconds.
        </motion.p>
        <motion.div
          variants={rise}
          custom={3}
          initial="out"
          animate={state}
          className="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row sm:items-center"
        >
          <Button href="/signup" variant="primary" size="lg" className="group">
            Start today
            <ArrowRight
              className="size-5 transition-transform duration-300 ease-out-quint group-hover:translate-x-1"
              aria-hidden="true"
            />
          </Button>
          <Button href="#how" size="lg">
            See what it does
            <ArrowDown className="size-5 text-ink-2" aria-hidden="true" />
          </Button>
        </motion.div>
        <motion.p variants={rise} custom={4} initial="out" animate={state} className="text-callout text-ink-3">
          A few questions, and your plan is ready.
        </motion.p>
      </div>

      <div ref={phone} className="relative mx-auto lg:mr-0">
        {/* The light the phone sits in */}
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-x-24 -inset-y-16 -z-10"
          style={{
            background:
              "radial-gradient(50% 42% at 50% 44%, color-mix(in oklab, var(--color-glow) 42%, transparent), transparent 72%)",
          }}
          initial={{ opacity: 0 }}
          animate={{ opacity: launched ? 1 : 0 }}
          transition={{ duration: 1.4, ease: EASE, delay: 0.3 }}
        />
        <motion.div
          initial={{ opacity: 0, y: 64, scale: 0.94, rotate: 2.5 }}
          animate={launched ? { opacity: 1, y: 0, scale: 1, rotate: 0 } : undefined}
          transition={{ duration: 1.1, ease: EASE, delay: 0.24 }}
        >
          <motion.div style={{ y: far }}>
            <PhoneDemo play={launched && seen} />
          </motion.div>
        </motion.div>

        <Chip
          launched={launched}
          delay={1.0}
          y={near}
          hue="train"
          className="-left-32 top-[9%] hidden xl:block"
          label="Push"
          value="4 exercises"
        />
        <Chip
          launched={launched}
          delay={1.15}
          y={near}
          hue="weight"
          className="-right-24 top-[70%] hidden xl:block"
          label="Weight"
          value="72.4 kg"
        />
      </div>
    </section>
  );
}

/** A small card from elsewhere in the app, floating by the phone on a wide screen. */
function Chip({
  launched,
  delay,
  y,
  hue,
  label,
  value,
  className,
}: {
  launched: boolean;
  delay: number;
  y: MotionValue<number>;
  hue: "train" | "weight";
  label: string;
  value: string;
  className?: string;
}) {
  return (
    <motion.div aria-hidden="true" className={cn("absolute", className)} style={{ y }}>
      <motion.div
        className="glass tint rounded-tile px-4 py-3"
        style={tint(hue)}
        initial={{ opacity: 0, scale: 0.8, y: 16 }}
        animate={launched ? { opacity: 1, scale: 1, y: 0 } : undefined}
        transition={{ type: "spring", stiffness: 300, damping: 24, delay }}
      >
        <p className="text-caption text-ink-2">{label}</p>
        <p className="num text-title2 font-bold leading-tight">{value}</p>
      </motion.div>
    </motion.div>
  );
}

// ──────────────────────────────────────────────────────────── sections ──

function Reveal({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 28 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.3 }}
      transition={{ duration: 0.7, ease: EASE, delay }}
    >
      {children}
    </motion.div>
  );
}

function Heading({ eyebrow, title, centre = false }: { eyebrow: string; title: string; centre?: boolean }) {
  return (
    <Reveal className={cn("space-y-3", centre && "text-center")}>
      <p className="text-callout font-semibold text-ink-3">{eyebrow}</p>
      <h2 className="text-[clamp(2rem,4.4vw,3.25rem)] font-bold leading-[1.04] tracking-[-0.03em]">{title}</h2>
    </Reveal>
  );
}

function Facts() {
  return (
    <section aria-label="How it works, in three numbers" className="mx-auto w-full max-w-[1120px] px-5 pt-10">
      <Reveal>
        <ul className="material grid grid-cols-1 divide-y divide-line sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {FACTS.map((f) => (
            <li key={f.label} className="flex items-baseline gap-3 px-6 py-5 sm:flex-col sm:gap-1 sm:py-6">
              <p className="flex shrink-0 items-baseline gap-1.5">
                <span className="num text-display font-bold">{f.number}</span>
                <span className="num text-title2 font-semibold text-ink-2">{f.unit}</span>
              </p>
              <p className="text-callout text-ink-2">{f.label}</p>
            </li>
          ))}
        </ul>
      </Reveal>
    </section>
  );
}

function Pains() {
  return (
    <section className="mx-auto w-full max-w-[1120px] px-5 pt-24 sm:pt-32">
      <Heading eyebrow="Why it keeps falling apart" title="It was never the plan that failed." />
      <ul className="grid grid-cols-1 gap-3 pt-10 sm:grid-cols-2">
        {PAINS.map((pain, i) => (
          <motion.li
            key={pain.line}
            className="material flex gap-4 p-6"
            initial={{ opacity: 0, y: 28 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.4 }}
            transition={{ duration: 0.7, ease: EASE, delay: (i % 2) * 0.08 }}
          >
            <span className="num pt-1 text-headline font-bold text-ink-3" aria-hidden="true">
              0{i + 1}
            </span>
            <div className="space-y-1.5">
              <p className="text-title2 font-semibold leading-tight tracking-tight">{pain.line}</p>
              <p className="text-callout text-ink-2">{pain.note}</p>
            </div>
          </motion.li>
        ))}
      </ul>
    </section>
  );
}

function Questions() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section className="mx-auto w-full max-w-[760px] px-5 pt-24 sm:pt-32">
      <Heading eyebrow="Questions" title="Before you start." centre />
      <Reveal className="pt-10">
        <ul className="material divide-y divide-line px-2">
          {FAQ.map(({ q, a }, i) => {
            const isOpen = open === i;
            return (
              <li key={q}>
                <h3>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={`faq-${i}`}
                    onClick={() => setOpen(isOpen ? null : i)}
                    className="flex min-h-[64px] w-full items-center justify-between gap-4 rounded-[22px] px-4 text-left text-headline font-semibold"
                  >
                    {q}
                    <span
                      aria-hidden="true"
                      className={cn(
                        "grid size-8 shrink-0 place-items-center rounded-full bg-fill transition-transform duration-300 ease-out-quint",
                        isOpen && "rotate-45 bg-fill-strong",
                      )}
                    >
                      <Plus className="size-4" />
                    </span>
                  </button>
                </h3>
                <AnimatePresence initial={false}>
                  {isOpen ? (
                    <Unfold>
                      <p id={`faq-${i}`} className="max-w-[62ch] px-4 pb-5 text-body text-ink-2">
                        {a}
                      </p>
                    </Unfold>
                  ) : null}
                </AnimatePresence>
              </li>
            );
          })}
        </ul>
      </Reveal>
    </section>
  );
}

function Join() {
  return (
    <section className="mx-auto w-full max-w-[1120px] px-5 pt-24 sm:pt-32">
      <motion.div
        className="material tint relative overflow-hidden px-6 py-14 text-center sm:px-10 sm:py-20"
        style={tint("glow")}
        initial={{ opacity: 0, y: 36, scale: 0.97 }}
        whileInView={{ opacity: 1, y: 0, scale: 1 }}
        viewport={{ once: true, amount: 0.3 }}
        transition={{ duration: 0.8, ease: EASE }}
      >
        <div className="mx-auto flex max-w-[620px] flex-col items-center gap-5">
          <LogoMark size={56} />
          <h2 className="text-[clamp(2rem,4.4vw,3.25rem)] font-bold leading-[1.04] tracking-[-0.03em]">
            No more Mondays.
          </h2>
          <p className="max-w-[44ch] text-headline font-normal text-ink-2">
            Not starting today? Leave your email and we&apos;ll write when there&apos;s something new. Nothing else.
          </p>
          <div className="w-full pt-2">
            <EmailForm />
          </div>
          <p className="text-callout text-ink-3">
            Ready now?{" "}
            <Link href="/signup" className="font-semibold text-ink underline decoration-line-strong underline-offset-4">
              Create your account
            </Link>
          </p>
        </div>
      </motion.div>
    </section>
  );
}
