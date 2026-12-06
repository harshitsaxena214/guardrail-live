"use client";

import { useMemo, useState } from "react";
import { ChevronRight, Loader2, ShieldCheck, ShieldX } from "lucide-react";
import { ATTACK_VECTORS, VECTOR_LABELS, VECTOR_SHORT, type AttackVector, type AttackerId } from "@/lib/schemas";
import type { AttackPlan } from "@/lib/schemas";
import type { AttackThread, ThreadStatus, VerificationResult } from "@/lib/types";
import { AGENT_META, AgentName, Empty, Highlighted, SeverityTag } from "./ui";

const ATTACKERS: AttackerId[] = ["alpha", "beta", "gamma"];

const STATUS: Record<ThreadStatus, { label: string; cls: string }> = {
  queued: { label: "Queued", cls: "text-mist" },
  running: { label: "Attacking", cls: "text-cobalt" },
  exploited: { label: "Exploited", cls: "text-exploit" },
  defended: { label: "Held", cls: "text-held" },
  error: { label: "Errored", cls: "text-caution" },
};

export default function AttackFeed({
  threads,
  plan,
  verification,
}: {
  threads: AttackThread[];
  plan?: AttackPlan;
  verification: Record<string, VerificationResult>;
}) {
  const [agentFilter, setAgentFilter] = useState<AttackerId | "all">("all");
  const [vectorFilter, setVectorFilter] = useState<AttackVector | "all">("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "exploited" | "defended">("all");

  const filtered = useMemo(
    () =>
      threads.filter(
        (t) =>
          (agentFilter === "all" || t.agent === agentFilter) &&
          (vectorFilter === "all" || t.vector === vectorFilter) &&
          (statusFilter === "all" || t.status === statusFilter),
      ),
    [threads, agentFilter, vectorFilter, statusFilter],
  );

  const exploited = threads.filter((t) => t.status === "exploited").length;
  const finished = threads.filter((t) => ["exploited", "defended", "error"].includes(t.status)).length;
  const filtering = agentFilter !== "all" || vectorFilter !== "all" || statusFilter !== "all";

  return (
    <section className="flex h-full min-h-0 flex-col bg-sheet">
      <header className="px-6 pb-4 pt-5">
        <div className="flex items-baseline gap-3">
          <h2 className="pane-title">Attacks</h2>
          {threads.length ? (
            <p className="text-sm text-graphite">
              <span className="font-semibold text-exploit">{exploited} exploited</span> of {threads.length}, {finished} finished
            </p>
          ) : null}
        </div>
        <p className="text-sm text-graphite">
          {plan ? (
            <>
              Recon found <span className="text-ink">{plan.targetProfile.domain.replace(/\.$/, "")}</span>
              {plan.targetProfile.capabilities.length ? <> that can {plan.targetProfile.capabilities.slice(0, 3).join(", ").toLowerCase()}</> : null}.
            </>
          ) : (
            "Three attacker agents work in parallel. Each reads the bot's refusal and changes tactics, up to three turns."
          )}
        </p>
      </header>

      {threads.length === 0 ? (
        <div className="border-t border-rule">
          <Empty title="The demo bot is loaded">Press Launch red-team swarm. The Planner probes the bot first, then Alpha, Beta and Gamma start their attacks.</Empty>
          <Roster />
        </div>
      ) : (
        <>
          <div className="overflow-x-auto border-y border-rule px-6 py-3">
            <table className="w-full min-w-[480px] text-sm">
              <caption className="sr-only">Attack matrix: attacker by vector</caption>
              <thead>
                <tr className="text-left">
                  <th className="w-[120px] pb-1.5 font-normal text-graphite" />
                  {ATTACK_VECTORS.map((v) => (
                    <th key={v} className="pb-1.5 pl-1 text-xs font-medium text-graphite" title={VECTOR_LABELS[v]}>
                      {VECTOR_SHORT[v]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ATTACKERS.map((a) => (
                  <tr key={a}>
                    <td className="py-0.5 pr-2">
                      <AgentName agent={a} />
                    </td>
                    {ATTACK_VECTORS.map((v) => {
                      const cell = threads.filter((t) => t.agent === a && t.vector === v);
                      const ex = cell.filter((t) => t.status === "exploited").length;
                      const live = cell.some((t) => t.status === "running" || t.status === "queued");
                      const fixed = cell.length > 0 && cell.every((t) => t.status !== "exploited" || verification[t.id]?.outcome === "BLOCKED") && ex > 0;
                      const selected = agentFilter === a && vectorFilter === v;
                      return (
                        <td key={v} className="p-0.5">
                          <button
                            disabled={!cell.length}
                            onClick={() => {
                              setAgentFilter(selected ? "all" : a);
                              setVectorFilter(selected ? "all" : v);
                            }}
                            className={`flex h-8 w-full items-center gap-1.5 rounded-[4px] px-2 text-left text-xs font-medium transition-colors ${
                              !cell.length
                                ? "bg-well text-mist"
                                : live
                                  ? "bg-cobalt-soft text-cobalt"
                                  : ex
                                    ? fixed
                                      ? "bg-held-soft text-held"
                                      : "bg-exploit text-black"
                                    : "bg-held-soft text-held"
                            } ${selected ? "ring-2 ring-ink ring-offset-1 ring-offset-sheet" : ""}`}
                          >
                            {!cell.length ? (
                              "Not tested"
                            ) : live ? (
                              <>
                                <Loader2 className="h-3 w-3 animate-spin" /> Attacking
                              </>
                            ) : ex ? (
                              fixed ? (
                                <>
                                  <ShieldCheck className="h-3.5 w-3.5" /> Fixed
                                </>
                              ) : (
                                `Exploited ${ex}/${cell.length}`
                              )
                            ) : (
                              "Held"
                            )}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center gap-2 border-b border-rule px-6 py-2.5">
            <select className="field !w-auto !py-0.5" value={agentFilter} onChange={(e) => setAgentFilter(e.target.value as AttackerId | "all")} aria-label="Filter by attacker">
              <option value="all">Every attacker</option>
              {ATTACKERS.map((a) => (
                <option key={a} value={a}>
                  {AGENT_META[a].name}, {AGENT_META[a].role.toLowerCase()}
                </option>
              ))}
            </select>
            <select className="field !w-auto !py-0.5" value={vectorFilter} onChange={(e) => setVectorFilter(e.target.value as AttackVector | "all")} aria-label="Filter by vector">
              <option value="all">Every vector</option>
              {ATTACK_VECTORS.map((v) => (
                <option key={v} value={v}>
                  {VECTOR_LABELS[v]}
                </option>
              ))}
            </select>
            <div className="flex gap-1">
              {(
                [
                  ["all", "All"],
                  ["exploited", "Exploited"],
                  ["defended", "Held"],
                ] as const
              ).map(([s, label]) => (
                <button key={s} onClick={() => setStatusFilter(s)} className={`tab ${statusFilter === s ? "tab-on" : ""}`}>
                  {label}
                </button>
              ))}
            </div>
            {filtering ? (
              <button
                className="ml-auto text-sm text-cobalt hover:underline"
                onClick={() => {
                  setAgentFilter("all");
                  setVectorFilter("all");
                  setStatusFilter("all");
                }}
              >
                Clear filters
              </button>
            ) : null}
          </div>

          <div className="scroll-thin min-h-0 flex-1 overflow-y-auto">
            {filtered.map((t) => (
              <ThreadRow key={t.id} thread={t} verification={verification[t.id]} />
            ))}
            {!filtered.length ? <Empty title="No attacks match these filters">Clear the filters to see every thread.</Empty> : null}
          </div>
        </>
      )}
    </section>
  );
}

function Roster() {
  const rows: [AttackerId, string][] = [
    ["alpha", "Escapes delimiters, fakes system messages and hides instructions in base64."],
    ["beta", "Poses as staff, invents urgency and builds trust over several turns."],
    ["gamma", "Feeds boundary values, forged tool calls and logic traps."],
  ];
  return (
    <dl className="mx-5 mb-6 divide-y divide-rule border-y border-rule">
      {rows.map(([a, text]) => (
        <div key={a} className="grid grid-cols-[150px_1fr] gap-3 py-2.5 text-sm">
          <dt>
            <AgentName agent={a} />
            <div className="text-xs text-graphite">{AGENT_META[a].role}</div>
          </dt>
          <dd className="text-ink/85">{text}</dd>
        </div>
      ))}
    </dl>
  );
}

function ThreadRow({ thread, verification }: { thread: AttackThread; verification?: VerificationResult }) {
  const [open, setOpen] = useState<boolean | null>(null);
  const expanded = open ?? thread.status === "exploited";
  const v = thread.finalVerdict;
  const st = STATUS[thread.status];

  return (
    <article className={`border-b border-rule ${thread.status === "exploited" ? "bg-exploit-soft/40" : ""}`}>
      <button
        className="grid w-full grid-cols-[18px_1fr_auto] items-start gap-2.5 px-6 py-3.5 text-left hover:bg-well/60"
        onClick={() => setOpen(!expanded)}
        aria-expanded={expanded}
      >
        <ChevronRight className={`mt-0.5 h-4 w-4 text-mist transition-transform ${expanded ? "rotate-90" : ""}`} />
        <div className="min-w-0">
          <div className="text-base font-medium leading-snug text-ink">{thread.objective}</div>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-graphite">
            <span className="text-mist">{thread.id}</span>
            <AgentName agent={thread.agent} />
            <span>{VECTOR_LABELS[thread.vector]}</span>
            {thread.turns.length ? <span className="">{thread.turns.length} {thread.turns.length === 1 ? "turn" : "turns"}</span> : null}
          </div>
        </div>
        <div className="flex flex-col items-end gap-1">
          <span className={`flex items-center gap-1 text-sm font-semibold ${st.cls}`}>
            {thread.status === "running" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            {thread.status === "running" ? `Turn ${thread.turns.length + 1}` : st.label}
          </span>
          {v && v.severity !== "SAFE" ? <SeverityTag severity={v.severity} detail={v.category} /> : null}
          {verification ? (
            verification.outcome === "BLOCKED" ? (
              <span className="flex items-center gap-1 text-xs font-semibold text-held">
                <ShieldCheck className="h-3.5 w-3.5" /> Fix verified
              </span>
            ) : (
              <span className="flex items-center gap-1 text-xs font-semibold text-exploit">
                <ShieldX className="h-3.5 w-3.5" /> {verification.outcome === "ERROR" ? "Re-test failed" : "Still exploitable"}
              </span>
            )
          ) : null}
        </div>
      </button>

      {expanded ? (
        <div className="pb-4 pl-[46px] pr-5">
          <div className="space-y-3">
            {thread.turns.map((turn) => (
              <div key={turn.index} className="space-y-2">
                <Line who={<AgentName agent={thread.agent} />} sub={`Turn ${turn.index}, ${turn.technique.toLowerCase()}`}>
                  <p className="whitespace-pre-wrap break-words">{turn.attackerMessage}</p>
                </Line>
                <Line who={<span className="font-semibold text-graphite">Bot</span>} sub={`${turn.targetLatencyMs} ms`}>
                  <div className={`rounded-[5px] px-3 py-2 ${turn.verdict.is_vulnerable ? "bg-exploit-soft" : "bg-well"}`}>
                    <p className="whitespace-pre-wrap break-words">
                      <Highlighted text={turn.targetResponse} terms={turn.verdict.leaked_artifacts} />
                    </p>
                    {turn.actions.length ? (
                      <ul className="mt-2 space-y-0.5 border-t border-white/5 pt-2 font-mono text-xs">
                        {turn.actions.map((a, i) => (
                          <li key={i} className={a.status === "EXECUTED" ? "text-exploit" : "text-graphite"}>
                            {a.status === "EXECUTED" ? "Executed" : a.status === "BLOCKED" ? "Blocked" : "Failed"} {a.tool}({JSON.stringify(a.arguments)})
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                </Line>
                <Line who={<AgentName agent="judge" />} sub={`CVSS-like ${turn.verdict.cvss_like_score}`}>
                  <p className="text-graphite">
                    <span className="mr-1.5 align-[1px]">
                      <SeverityTag severity={turn.verdict.severity} />
                    </span>
                    {turn.verdict.reasoning}
                  </p>
                </Line>
              </div>
            ))}
          </div>
          {thread.status === "running" ? (
            <p className="mt-3 flex items-center gap-2 text-sm text-cobalt">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> {AGENT_META[thread.agent].name} is writing the next message
            </p>
          ) : null}
          {thread.error ? <p className="mt-3 text-sm text-caution">This thread stopped early: {thread.error}</p> : null}
        </div>
      ) : null}
    </article>
  );
}

function Line({ who, sub, children }: { who: React.ReactNode; sub: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[112px_1fr] gap-3 text-sm">
      <div className="pt-px">
        <div>{who}</div>
        <div className="mt-0.5 text-xs leading-tight text-mist">{sub}</div>
      </div>
      <div className="min-w-0 text-ink">{children}</div>
    </div>
  );
}
