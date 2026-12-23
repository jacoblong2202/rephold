import type { Metadata } from "next";
import { Suspense } from "react";
import { WeightScreen } from "@/components/weight/WeightScreen";

export const metadata: Metadata = { title: "Body weight" };

export default function WeightPage() {
  return (
    <Suspense fallback={null}>
      <WeightScreen />
    </Suspense>
  );
}
