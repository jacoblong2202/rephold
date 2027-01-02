import type { Metadata } from "next";
import { DietScreen } from "@/components/diet/DietScreen";

export const metadata: Metadata = { title: "Food" };

export default function DietPage() {
  return <DietScreen />;
}
