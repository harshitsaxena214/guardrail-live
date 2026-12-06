import type { Metadata } from "next";
import CommandCenter from "@/components/CommandCenter";

export const metadata: Metadata = {
  title: "Console - GuardRail Live",
};

export default function ConsolePage() {
  return <CommandCenter />;
}
