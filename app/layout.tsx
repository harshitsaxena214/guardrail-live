import type { Metadata } from "next";
import "@fontsource-variable/schibsted-grotesk";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";

export const metadata: Metadata = {
  title: "GuardRail Live - red-team, patch and re-test your AI agent",
  description:
    "Multi-agent adversarial red-teaming, evaluation and closed-loop auto-patching for AI agents and LLM endpoints.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
