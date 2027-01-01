"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useActionState } from "react";
import { joinWaitlist, type JoinSource, type JoinState } from "@/app/(site)/welcome/actions";
import { Spinner } from "@/components/ui/Button";
import { EASE } from "@/components/ui/motion";

const IDLE: JoinState = { status: "idle" };

/** One field and one button. Once it has saved, the form gives way to a tick that draws itself. */
export function EmailForm({ source = "welcome", label = "Keep me posted" }: { source?: JoinSource; label?: string }) {
  const [state, action, pending] = useActionState(joinWaitlist, IDLE);

  return (
    <div className="mx-auto w-full max-w-[480px]">
      <AnimatePresence mode="wait" initial={false}>
        {state.status === "done" ? (
          <motion.div
            key="done"
            role="status"
            className="flex min-h-[58px] items-center justify-center gap-3"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.42, ease: EASE }}
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-cta">
              <svg viewBox="0 0 24 24" className="size-5" fill="none" aria-hidden="true">
                <motion.path
                  d="M5.5 12.5l4.2 4.2L18.5 7.8"
                  stroke="var(--color-on-cta)"
                  strokeWidth={3}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 0.28, delay: 0.18, ease: EASE }}
                />
              </svg>
            </span>
            <p className="text-headline font-semibold">You&apos;re on the list.</p>
          </motion.div>
        ) : (
          <motion.form
            key="form"
            action={action}
            className="space-y-3"
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2, ease: EASE }}
          >
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <label htmlFor="waitlist-email" className="sr-only">
                Email address
              </label>
              <input
                id="waitlist-email"
                name="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                required
                placeholder="you@example.com"
                aria-describedby={state.status === "error" ? "waitlist-error" : undefined}
                aria-invalid={state.status === "error" || undefined}
                className="field !min-h-[58px] !rounded-full !px-6 sm:flex-1"
              />
              <input type="hidden" name="source" value={source} />
              {/* Not for people. See the action. */}
              <input type="text" name="company" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
              <button
                type="submit"
                disabled={pending}
                aria-busy={pending || undefined}
                className="pressable inline-flex min-h-[58px] shrink-0 items-center justify-center gap-2 rounded-full bg-cta px-7 text-headline font-semibold text-on-cta shadow-[inset_0_1px_0_rgb(255_255_255/0.4),0_6px_20px_color-mix(in_oklab,var(--color-cta)_20%,transparent)] disabled:opacity-60"
              >
                {pending ? <Spinner /> : null}
                {label}
              </button>
            </div>
            <p id="waitlist-error" role="alert" className="min-h-5 text-callout text-danger">
              {state.status === "error" ? state.message : null}
            </p>
          </motion.form>
        )}
      </AnimatePresence>
    </div>
  );
}
