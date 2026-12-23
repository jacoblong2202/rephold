import type { Metadata } from "next";
import { PlanBuilder } from "@/components/training/PlanBuilder";

export const metadata: Metadata = { title: "Build a plan" };

export default function PlanPage() {
  return <PlanBuilder />;
}
