import type { Metadata } from "next";
import { Suspense } from "react";
import { ExerciseScreen } from "@/components/training/ExerciseScreen";

export const metadata: Metadata = { title: "Exercise" };

export default function ExercisePage() {
  return (
    <Suspense fallback={null}>
      <ExerciseScreen />
    </Suspense>
  );
}
