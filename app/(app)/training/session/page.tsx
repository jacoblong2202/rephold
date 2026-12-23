import type { Metadata } from "next";
import { Suspense } from "react";
import { SessionScreen, SessionSkeleton } from "@/components/training/SessionScreen";

export const metadata: Metadata = { title: "Session" };

export default function SessionPage() {
  return (
    <Suspense fallback={<SessionSkeleton />}>
      <SessionScreen />
    </Suspense>
  );
}
