import type { Metadata } from "next";
import Link from "next/link";
import { LaunchNow } from "@/components/Launch";
import { EmailForm } from "@/components/landing/EmailForm";
import { AppGate } from "@/components/site/AppGate";
import { LogoMark } from "@/components/ui/Logo";

export const metadata: Metadata = {
  title: { absolute: "RepHold · Join the waitlist" },
  description:
    "A consistency app for people who lift. Training, food and body weight on one screen, logged in under 30 seconds a day.",
  alternates: { canonical: "/waitlist" },
};

/** The short landing page: the name, one line about the app, and the email form. Nothing to scroll. */
export default function WaitlistPage() {
  return (
    <>
      <AppGate />
      <LaunchNow />
      <div className="mx-auto flex min-h-dvh w-full max-w-[640px] flex-col px-6 pb-[max(env(safe-area-inset-bottom),20px)] pt-[max(env(safe-area-inset-top),28px)]">
        <header className="flex items-center justify-center gap-2.5">
          <LogoMark size={30} />
          <span className="text-headline font-bold tracking-tight">RepHold</span>
        </header>

        <main className="enter flex flex-1 flex-col justify-center py-14 text-center">
          <h1 className="text-balance text-[2.5rem] font-bold leading-[1.05] tracking-tight sm:text-display">
            Track every rep.
            <br />
            Hold your streak.
          </h1>
          <p className="mx-auto mt-5 max-w-[440px] text-pretty text-body text-ink-2">
            Training, food and body weight on one screen, logged in under 30 seconds a day. Leave your email and
            we&apos;ll tell you when it&apos;s ready.
          </p>
          <div className="mt-9">
            <EmailForm source="waitlist" label="Join the waitlist" />
          </div>
        </main>

        <footer className="flex items-center justify-center gap-6 text-callout text-ink-3">
          <Link href="/privacy" className="inline-flex min-h-11 items-center hover:text-ink">
            Privacy
          </Link>
          <Link href="/terms" className="inline-flex min-h-11 items-center hover:text-ink">
            Terms
          </Link>
        </footer>
      </div>
    </>
  );
}
