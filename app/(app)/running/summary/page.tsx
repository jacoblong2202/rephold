import type { Metadata } from "next";
import { Suspense } from "react";
import { RunSummary } from "@/components/running/RunSummary";

export const metadata: Metadata = { title: "Run" };

export default function Page() {
  return (
    <Suspense>
      <RunSummary />
    </Suspense>
  );
}
