import type { Metadata } from "next";
import { Suspense } from "react";
import { RunningScreen } from "@/components/running/RunningScreen";

export const metadata: Metadata = { title: "Running" };

export default function Page() {
  return (
    <Suspense>
      <RunningScreen />
    </Suspense>
  );
}
