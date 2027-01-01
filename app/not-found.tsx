import type { Metadata } from "next";
import { Stopped } from "@/components/site/Stopped";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return <Stopped title="Nothing here" body="That page doesn't exist, or it has moved." homeLabel="Go to RepHold" />;
}
