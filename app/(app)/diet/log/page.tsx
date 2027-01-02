import type { Metadata } from "next";
import { Suspense } from "react";
import { LogFoodScreen } from "@/components/diet/LogFoodScreen";

export const metadata: Metadata = { title: "Log food" };

export default function LogFoodPage() {
  return (
    <Suspense fallback={null}>
      <LogFoodScreen />
    </Suspense>
  );
}
