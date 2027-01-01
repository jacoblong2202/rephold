"use client";

import { Crashed } from "@/components/site/Stopped";

export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  return <Crashed error={error} retry={retry} />;
}
