"use client";

import { useSearchParams } from "next/navigation";
import { Screen, SubHeader } from "@/components/ui/primitives";
import { ExerciseHistory } from "./ExerciseHistory";

export function ExerciseScreen() {
  const name = useSearchParams().get("name") ?? "";
  return (
    <Screen tabbed={false}>
      <SubHeader title={name || "Exercise"} backHref="/training/history?view=records" />
      <ExerciseHistory key={name} name={name} />
    </Screen>
  );
}
