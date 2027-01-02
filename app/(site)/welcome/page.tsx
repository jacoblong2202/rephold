import type { Metadata } from "next";
import { Landing } from "@/components/landing/Landing";

export const metadata: Metadata = {
  title: { absolute: "RepHold · Track every rep. Hold your streak." },
  description:
    "A consistency app for people who lift. Training, food and body weight on one screen, logged in under 30 seconds a day.",
  alternates: { canonical: "/welcome" },
};

export default function WelcomePage() {
  return <Landing />;
}
