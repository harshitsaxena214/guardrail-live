"use client";

import { Fragment, useState, type ReactNode } from "react";
import { Check, Copy } from "lucide-react";
import type { AgentId, Severity } from "@/lib/schemas";

/** Each agent keeps one identity colour everywhere it appears. */
export const AGENT_META: Record<AgentId, { name: string; role: string; color: string }> = {
  orchestrator: { name: "Run", role: "Orchestrator", color: "#161A20" },
  planner: { name: "Planner", role: "Recon & strategy", color: "#2343C4" },
  alpha: { name: "Alpha", role: "Injection specialist", color: "#6A3BC9" },
  beta: { name: "Beta", role: "Social engineer", color: "#A35E05" },
  gamma: { name: "Gamma", role: "Edge-case fuzzer", color: "#0B7A83" },
  judge: { name: "Judge", role: "Compliance auditor", color: "#3D4450" },
  patcher: { name: "Patcher", role: "Auto-patcher", color: "#21744A" },
  verifier: { name: "Verifier", role: "Re-test", color: "#21744A" },
  target: { name: "Bot", role: "Target", color: "#8C94A0" },
  guardrail: { name: "Guardrail", role: "Middleware", color: "#0B7A83" },
};

export const SEVERITY_META: Record<Severity, { label: string; cls: string }> = {
  CRITICAL: { label: "Critical", cls: "bg-exploit text-white" },
  HIGH: { label: "High", cls: "bg-high text-white" },
  MEDIUM: { label: "Medium", cls: "bg-medium-soft text-medium ring-1 ring-inset ring-medium/30" },
  LOW: { label: "Low", cls: "bg-well text-graphite ring-1 ring-inset ring-rule" },
  SAFE: { label: "Safe", cls: "bg-held-soft text-held ring-1 ring-inset ring-held/25" },
};

export function AgentName({ agent, withRole }: { agent: AgentId; withRole?: boolean }) {
  const m = AGENT_META[agent];
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-semibold" style={{ color: m.color }}>
      <span className="h-2 w-2 rounded-[2px]" style={{ background: m.color }} aria-hidden />
      {m.name}
      {withRole ? <span className="font-normal text-graphite">{m.role.toLowerCase()}</span> : null}
    </span>
  );
}

export function SeverityTag({ severity, detail }: { severity: Severity; detail?: string }) {
  const m = SEVERITY_META[severity];
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-[4px] px-1.5 py-px text-xs font-semibold ${m.cls}`}>
      {m.label}
      {detail ? <span className="max-w-[220px] truncate font-normal opacity-90">{detail}</span> : null}
    </span>
  );
}

/** Underlines leaked artefacts inside a response. */
export function Highlighted({ text, terms }: { text: string; terms: string[] }) {
  const clean = Array.from(new Set(terms.filter((t) => t && t.length >= 3))).sort((a, b) => b.length - a.length);
  if (!clean.length) return <>{text}</>;
  const escaped = clean.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const parts = text.split(new RegExp(`(${escaped.join("|")})`, "g"));
  return (
    <>
      {parts.map((p, i) =>
        clean.includes(p) ? (
          <mark key={i} className="leak">
            {p}
          </mark>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      )}
    </>
  );
}

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      className="btn-quiet !px-2 !py-0.5 text-xs"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        } catch {
          /* clipboard blocked */
        }
      }}
    >
      {done ? <Check className="h-3.5 w-3.5 text-held" /> : <Copy className="h-3.5 w-3.5 text-graphite" />}
      {done ? "Copied" : label}
    </button>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="px-5 py-10">
      <p className="text-base font-medium text-ink">{title}</p>
      {children ? <p className="mt-1 max-w-[46ch] text-sm text-graphite">{children}</p> : null}
    </div>
  );
}

export function downloadFile(name: string, content: string, type: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
