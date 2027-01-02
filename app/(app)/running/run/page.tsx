import type { Metadata } from "next";
import { Suspense } from "react";
import { RunScreen } from "@/components/running/RunScreen";

export const metadata: Metadata = { title: "Run" };

export default function Page() {
  return (
    <Suspense>
      <RunScreen />
    </Suspense>
  );
}
