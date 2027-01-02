"use client";

import { ChevronRight } from "@/components/ui/icons";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { FieldLabel } from "@/components/ui/controls";
import { Sheet } from "@/components/ui/Sheet";
import { haptic } from "@/lib/haptics";
import { useInPhoneApp } from "@/lib/reminders";
import { useStore } from "@/lib/store";

const MAX = 4000;

/** A row in Settings that opens a note to the people who make the app. */
export function Feedback() {
  const { supabase, toast } = useStore();
  const pathname = usePathname();
  const inPhoneApp = useInPhoneApp();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function send() {
    const text = message.trim();
    if (!text || sending) return;
    setSending(true);
    setProblem(null);
    const { error } = await supabase
      .from("feedback")
      .insert({ message: text.slice(0, MAX), context: `${inPhoneApp ? "phone app" : "browser"} ${pathname}` });
    setSending(false);
    if (error) {
      haptic("warning");
      setProblem("That didn't send. Check your connection and try again.");
      return;
    }
    haptic("success");
    setMessage("");
    setOpen(false);
    toast({ title: "Sent. Thank you." });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="material pressable flex min-h-[64px] w-full items-center gap-3 px-4 py-3 text-left"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-body font-semibold">Send feedback</span>
          <span className="block text-caption text-ink-2">What&apos;s broken, missing or annoying. It all gets read.</span>
        </span>
        <ChevronRight className="size-5 shrink-0 text-ink-3" aria-hidden="true" />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Send feedback">
        <div className="space-y-4">
          <div>
            <FieldLabel htmlFor="feedback-message">Your message</FieldLabel>
            <textarea
              id="feedback-message"
              className="field min-h-[148px] resize-none py-3 leading-snug"
              placeholder="What happened, or what would make this better?"
              maxLength={MAX}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              aria-describedby={problem ? "feedback-problem" : undefined}
            />
          </div>
          {problem ? (
            <p id="feedback-problem" role="alert" className="px-1 text-callout font-medium text-danger">
              {problem}
            </p>
          ) : null}
          <Button variant="primary" size="lg" className="w-full" loading={sending} disabled={!message.trim()} onClick={send}>
            Send
          </Button>
          <p className="px-1 text-center text-caption text-ink-3">Sent with your account, so we can reply by email.</p>
        </div>
      </Sheet>
    </>
  );
}
