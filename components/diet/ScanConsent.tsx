"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { answerScanConsent, CONSENT_ASKED, scanConsentWaiting } from "@/lib/scanConsent";

/**
 * Asked once, the first time a meal is sent for an estimate: what leaves the phone, who it
 * goes to and what they do with it. Closing the sheet any other way counts as a no.
 */
export function ScanConsent() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onAsked = () => setOpen(true);
    window.addEventListener(CONSENT_ASKED, onAsked);
    const late = scanConsentWaiting() ? setTimeout(onAsked, 0) : undefined;
    return () => {
      window.removeEventListener(CONSENT_ASKED, onAsked);
      clearTimeout(late);
    };
  }, []);

  const answer = (yes: boolean) => {
    setOpen(false);
    answerScanConsent(yes);
  };

  return (
    <Sheet open={open} onClose={() => answer(false)} title="Estimates use AI">
      <div className="space-y-4">
        <p className="text-callout text-ink-2">
          To estimate a meal, RepHold sends your photo, or the words you type, to Anthropic&apos;s Claude AI. It
          reads the meal and sends back the numbers.
        </p>
        <ul className="space-y-2 text-callout text-ink-2">
          <li>Only the meal is sent. Not your name, email or anything else in your account.</li>
          <li>Anthropic doesn&apos;t use it to train its AI.</li>
          <li>RepHold keeps a small thumbnail with the meal you log, and nothing else.</li>
        </ul>
        <div className="space-y-2">
          <Button variant="primary" size="lg" className="w-full" onClick={() => answer(true)}>
            Allow estimates
          </Button>
          <Button variant="ghost" className="w-full" onClick={() => answer(false)}>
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
  );
}
