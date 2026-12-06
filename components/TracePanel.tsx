"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { AgentId } from "@/lib/schemas";
import type { TraceEntry, TraceKind, UsageSummary } from "@/lib/types";
import { AGENT_META, AgentName, Empty } from "./ui";

const FILTERS: { id: string; label: string; agents: AgentId[] | null }[] = [
  { id: "all", label: "All", agents: null },
  { id: "swarm", label: "Attackers", agents: ["alpha", "beta", "gamma"] },
  { id: "judge", label: "Judge", agents: ["judge", "verifier"] },
  { id: "ops", label: "Plan & patch", agents: ["orchestrator", "planner", "patcher", "guardrail"] },
  { id: "issues", label: "Recoveries", agents: null },
];

const KIND_NOTE: Partial<Record<TraceKind, { text: string; cls: string }>> = {
  retry: { text: "Retry", cls: "text-caution" },
  fallback: { text: "Fallback", cls: "text-caution" },
  error: { text: "Alert", cls: "text-exploit" },
  done: { text: "Done", cls: "text-held" },
};

export default function TracePanel({
  trace,
  usage,
  startedAt,
  running,
}: {
  trace: TraceEntry[];
  usage: UsageSummary;
  startedAt?: number;
  running: boolean;
}) {
  const [filter, setFilter] = useState("all");
  const [follow, setFollow] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);

  const visible = useMemo(() => {
    if (filter === "issues") return trace.filter((t) => t.kind === "retry" || t.kind === "fallback" || t.kind === "error");
    const f = FILTERS.find((x) => x.id === filter)!;
    return f.agents ? trace.filter((t) => f.agents!.includes(t.agent)) : trace;
  }, [trace, filter]);

  useEffect(() => {
    if (follow && scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [visible, follow]);

  const totals = useMemo(() => {
    const vals = Object.values(usage).filter(Boolean);
    return {
      calls: vals.reduce((n, u) => n + u!.calls, 0),
      tokens: vals.reduce((n, u) => n + u!.promptTokens + u!.completionTokens, 0),
      cost: vals.reduce((n, u) => n + u!.costUsd, 0),
      retries: vals.reduce((n, u) => n + u!.retries, 0),
    };
  }, [usage]);

  const active = useMemo(() => {
    if (!running) return new Set<AgentId>();
    const cutoff = Date.now() - 5000;
    return new Set(trace.filter((t) => t.ts > cutoff).map((t) => t.agent));
  }, [trace, running]);

  return (
    <section className="flex h-full min-h-0 flex-col bg-sheet">
      <header className="px-4 pb-2 pt-3">
        <h2 className="pane-title">Run log</h2>
        <p className="text-sm text-graphite">Every agent step, model call and recovery, as it happens.</p>
        <div className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1">
          {(["planner", "alpha", "beta", "gamma", "judge", "patcher"] as AgentId[]).map((a) => (
            <span key={a} className={`flex items-center gap-1 text-xs ${active.has(a) ? "text-ink" : "text-mist"}`}>
              <span
                className={`h-1.5 w-1.5 rounded-full ${active.has(a) ? "beat" : ""}`}
                style={{ background: active.has(a) ? AGENT_META[a].color : "#3A3A40" }}
              />
              {AGENT_META[a].name}
            </span>
          ))}
        </div>
      </header>

      <nav className="flex gap-1 border-y border-rule px-3 py-1.5" aria-label="Filter run log">
        {FILTERS.map((f) => (
          <button key={f.id} onClick={() => setFilter(f.id)} className={`tab ${filter === f.id ? "tab-on" : ""}`}>
            {f.label}
          </button>
        ))}
      </nav>

      <div
        ref={scrollRef}
        className="scroll-thin min-h-0 flex-1 overflow-y-auto"
        onScroll={(e) => {
          const el = e.currentTarget;
          setFollow(el.scrollHeight - el.scrollTop - el.clientHeight < 40);
        }}
      >
        {visible.length === 0 ? (
          <Empty title={trace.length ? "Nothing matches this filter" : "No run yet"}>
            {trace.length ? "Pick another filter to see the rest of the log." : "Launch the swarm and each step will appear here with its latency and token cost."}
          </Empty>
        ) : (
          <ol className="py-1">
            {visible.map((t) => {
              const note = KIND_NOTE[t.kind];
              return (
                <li
                  key={t.id}
                  className={`grid grid-cols-[46px_1fr] gap-2 px-3 py-1.5 ${t.kind === "error" ? "bg-exploit-soft/70" : t.kind === "retry" || t.kind === "fallback" ? "bg-caution-soft/70" : ""}`}
                >
                  <span className="pt-px text-right text-xs text-mist">{startedAt ? `${((t.ts - startedAt) / 1000).toFixed(1)}s` : ""}</span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline gap-x-2 text-sm">
                      <AgentName agent={t.agent} />
                      {t.threadId ? <span className="text-xs text-graphite">{t.threadId}</span> : null}
                      {note ? <span className={`text-xs font-semibold ${note.cls}`}>{note.text}</span> : null}
                      <span className="ml-auto text-xs text-mist">
                        {t.latencyMs != null ? `${t.latencyMs} ms` : ""}
                        {t.tokens ? `${t.latencyMs != null ? ", " : ""}${t.tokens.prompt + t.tokens.completion} tok` : ""}
                      </span>
                    </div>
                    <p className="break-words text-sm text-ink/85">{t.message}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>

      <footer className="grid grid-cols-4 border-t border-rule">
        <Stat label="Model calls" value={String(totals.calls)} />
        <Stat label="Tokens" value={totals.tokens.toLocaleString()} />
        <Stat label="Recoveries" value={String(totals.retries)} warn={totals.retries > 0} />
        <Stat label="Cost" value={`$${totals.cost.toFixed(3)}`} />
      </footer>
    </section>
  );
}

function Stat({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className="border-r border-rule px-3 py-2 last:border-r-0">
      <div className={`text-base font-semibold ${warn ? "text-caution" : "text-ink"}`}>{value}</div>
      <div className="text-xs text-graphite">{label}</div>
    </div>
  );
}
