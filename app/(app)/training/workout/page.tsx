import type { Metadata } from "next";
import { Suspense } from "react";
import { EditorSkeleton, WorkoutEditor } from "@/components/training/WorkoutEditor";

export const metadata: Metadata = { title: "Workout" };

export default function WorkoutPage() {
  return (
    <Suspense fallback={<EditorSkeleton />}>
      <WorkoutEditor />
    </Suspense>
  );
}
