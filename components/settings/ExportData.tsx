"use client";

import { Download } from "@/components/ui/icons";
import { useState } from "react";
import { Spinner } from "@/components/ui/Button";
import { collectExport, deliverExport } from "@/lib/export";
import { haptic } from "@/lib/haptics";
import { useInPhoneApp } from "@/lib/reminders";
import { useStore } from "@/lib/store";

/** A row in Settings that hands over a copy of everything the person has logged, as one file. */
export function ExportData() {
  const { supabase, toast, today, pending } = useStore();
  const inPhoneApp = useInPhoneApp();
  const [working, setWorking] = useState(false);

  async function run() {
    if (working) return;
    // A file can't leave the phone app's own window, so it says where to get one instead.
    if (inPhoneApp) return toast({ title: "Open rephold.app in a browser to download your data." });
    if (pending > 0) return toast({ title: "Some changes are still waiting to save. Try again in a moment." });
    setWorking(true);
    const data = await collectExport(supabase);
    const sent = data ? await deliverExport(data, today ?? "export") : false;
    setWorking(false);
    if (!sent) {
      haptic("warning");
      toast({ title: data ? "This browser couldn't save the file." : "Couldn't collect your data. Try again." });
    }
  }

  return (
    <button
      type="button"
      onClick={() => void run()}
      aria-busy={working || undefined}
      className="material pressable flex min-h-[64px] w-full items-center gap-3 px-4 py-3 text-left"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-body font-semibold">Download my data</span>
        <span className="block text-caption text-ink-2">
          Every workout, meal and weigh-in, as one file you can keep.
        </span>
      </span>
      {working ? <Spinner /> : <Download className="size-5 shrink-0 text-ink-3" aria-hidden="true" />}
    </button>
  );
}
