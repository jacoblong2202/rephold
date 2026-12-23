import type { Metadata } from "next";
import { Suspense } from "react";
import { HistoryScreen } from "@/components/training/HistoryScreen";

export const metadata: Metadata = { title: "History" };

export default function HistoryPage() {
  return (
    <Suspense fallback={null}>
      <HistoryScreen />
    </Suspense>
  );
}
