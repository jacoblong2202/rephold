import type { Metadata } from "next";
import { DietScreen } from "@/components/diet/DietScreen";

export const metadata: Metadata = { title: "Diet" };

export default function DietPage() {
  return <DietScreen />;
}
