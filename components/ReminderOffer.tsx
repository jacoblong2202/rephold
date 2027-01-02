"use client";

import { Bell } from "@/components/ui/icons";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { tint } from "@/lib/habitLook";
import {
  askPhoneForReminders,
  closeReminderOffer,
  REMINDER_REPLY,
  saveReminderSettings,
  useInPhoneApp,
  useReminderOffer,
  useReminderSettings,
} from "@/lib/reminders";

/**
 * Offers daily reminders once, at the end of onboarding in the phone app. After that they
 * live in Settings: the offer does not follow anyone round the app.
 */
export function ReminderOffer() {
  const inPhoneApp = useInPhoneApp();
  const open = useReminderOffer();
  const settings = useReminderSettings();
  const [asking, setAsking] = useState(false);

  // The phone's own permission question comes next; its answer settles the offer.
  useEffect(() => {
    if (!asking) return;
    const onReply = (event: Event) => {
      const detail = (event as CustomEvent<{ allowed?: unknown }>).detail;
      if (detail?.allowed === true) saveReminderSettings({ ...settings, on: true });
      setAsking(false);
      closeReminderOffer();
    };
    window.addEventListener(REMINDER_REPLY, onReply);
    askPhoneForReminders(true);
    return () => window.removeEventListener(REMINDER_REPLY, onReply);
  }, [asking, settings]);

  if (!inPhoneApp || !open || settings.on) return null;
  return (
    <section className="material tint space-y-3 p-4" style={tint("day")} aria-label="Reminders">
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-day/20 text-day">
          <Bell className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2 className="text-headline font-semibold">Want a reminder?</h2>
          <p className="text-callout text-ink-2">
            What&apos;s due at {settings.morning}, and what&apos;s still open at {settings.evening}. It also sounds when
            a rest between sets is over.
          </p>
        </div>
      </div>
      <div className="flex gap-2">
        <Button size="sm" className="flex-1" onClick={() => setAsking(true)} loading={asking}>
          Turn on
        </Button>
        <Button size="sm" variant="ghost" className="flex-1" onClick={closeReminderOffer}>
          Not now
        </Button>
      </div>
    </section>
  );
}
