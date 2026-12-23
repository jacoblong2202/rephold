import type { Metadata } from "next";
import { Suspense } from "react";
import { TrainingScreen } from "@/components/training/TrainingScreen";

export const metadata: Metadata = { title: "Training" };

export default function TrainingPage() {
  return (
    <Suspense fallback={null}>
      <TrainingScreen />
    </Suspense>
  );
}
