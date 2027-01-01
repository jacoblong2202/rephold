"use client";

import { useEffect } from "react";
import { LaunchNow } from "@/components/Launch";
import { Button } from "@/components/ui/Button";
import { LogoMark } from "@/components/ui/Logo";

/** What a page shows when it can't go on: a short note and a way forward, in the app's own look. */
export function Stopped({
  title,
  body,
  onRetry,
  home = "/",
  homeLabel = "Back to Today",
}: {
  title: string;
  body: string;
  onRetry?: () => void;
  home?: string;
  homeLabel?: string;
}) {
  return (
    <>
      <LaunchNow />
      <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col items-center justify-center gap-6 px-6 pb-[max(env(safe-area-inset-bottom),24px)] pt-[max(env(safe-area-inset-top),24px)] text-center">
        <LogoMark size={56} />
        <div className="space-y-2">
          <h1 className="text-title2 font-bold tracking-tight">{title}</h1>
          <p className="text-body text-ink-2">{body}</p>
        </div>
        <div className="flex w-full flex-col gap-2.5">
          {onRetry ? (
            <Button variant="primary" size="md" onClick={onRetry}>
              Try again
            </Button>
          ) : null}
          <Button href={home} variant={onRetry ? "fill" : "primary"} size="md">
            {homeLabel}
          </Button>
        </div>
      </main>
    </>
  );
}

/** The body of an `error.tsx`: notes the error for the logs and offers another go. */
export function Crashed({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <Stopped
      title="Something went wrong"
      body="That screen hit a problem. What you've logged is safe. Try again, or head back to Today."
      onRetry={retry}
    />
  );
}
