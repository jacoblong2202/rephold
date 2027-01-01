import type { Metadata } from "next";
import { Suspense } from "react";
import { ProgressScreen } from "@/components/progress/ProgressScreen";

export const metadata: Metadata = { title: "Progress" };

export default function ProgressPage() {
  return (
    <Suspense fallback={null}>
      <ProgressScreen />
    </Suspense>
  );
}
