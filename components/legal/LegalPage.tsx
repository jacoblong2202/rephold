"use client";

import { ChevronLeft } from "@/components/ui/icons";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { LEGAL_UPDATED } from "@/lib/legal";

/** A plain reading page: one column, real headings, and a way back to wherever it was opened from. */
export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  const router = useRouter();
  return (
    <main className="safe-top mx-auto min-h-dvh w-full max-w-[430px] px-5 pb-16">
      <button
        type="button"
        onClick={() => (window.history.length > 1 ? router.back() : router.replace("/"))}
        className="pressable -ml-2 flex min-h-11 items-center gap-1 pr-3 text-callout font-semibold text-ink-2"
      >
        <ChevronLeft className="size-5" aria-hidden="true" />
        Back
      </button>
      <header className="space-y-1 pb-6 pt-3">
        <h1 className="text-title1 font-bold tracking-tight">{title}</h1>
        <p className="text-callout text-ink-3">Last updated {LEGAL_UPDATED}</p>
      </header>
      <div className="space-y-7">{children}</div>
    </main>
  );
}

export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2.5 text-callout leading-relaxed text-ink-2 [&_a]:font-semibold [&_a]:text-ink [&_a]:underline [&_a]:underline-offset-2 [&_li]:pl-1 [&_strong]:font-semibold [&_strong]:text-ink [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5">
      <h2 className="text-headline font-bold text-ink">{title}</h2>
      {children}
    </section>
  );
}
