"use client";

import { useMemo, useState } from "react";
import { Download, Loader2, ShieldCheck, ShieldX } from "lucide-react";
import { VECTOR_LABELS } from "@/lib/schemas";
import type { AttackThread, AuditReport, PatchBundle, ScoreBreakdown, VerificationResult } from "@/lib/types";
import { diffLines, type DiffLine } from "@/lib/diff";
import { buildMarkdownReport } from "@/lib/report";
import VulnRadar from "./VulnRadar";
import { AgentName, CopyButton, Empty, SeverityTag, downloadFile } from "./ui";

type Tab = "diff" | "code" | "verify";

export default function RemediationPanel({
  patch,
  verification,
  threads,
  before,
  after,
  report,
  phase,
}: {
  patch?: PatchBundle;
  verification: Record<string, VerificationResult>;
  threads: AttackThread[];
  before?: ScoreBreakdown;
  after?: ScoreBreakdown;
  report?: AuditReport;
  phase?: string;
}) {
  const [tab, setTab] = useState<Tab>("diff");
  const results = Object.values(verification);
  const blocked = results.filter((r) => r.outcome === "BLOCKED").length;
  const pending = threads.filter((t) => t.finalVerdict?.is_vulnerable && !verification[t.id]);

  return (
    <section className="flex h-full min-h-0 flex-col bg-sheet">
      <header className="flex items-start gap-3 px-5 pb-4 pt-5">
        <div className="min-w-0 flex-1">
          <h2 className="pane-title">Fix</h2>
          <p className="text-sm text-graphite">A hardened prompt and guardrail code, re-tested with the same exploits.</p>
        </div>
        <ExportMenu report={report} />
      </header>

      <figure className="border-y border-rule px-2 py-1">
        {before ? (
          <>
            <VulnRadar before={before} after={after} />
            <figcaption className="flex justify-center gap-4 pb-1 text-xs text-graphite">
              <span className="flex items-center gap-1.5">
                <span className="h-0.5 w-3 bg-exploit" /> Exposure before patch
              </span>
              {after ? (
                <span className="flex items-center gap-1.5">
                  <span className="h-0.5 w-3 bg-held" /> After patch
                </span>
              ) : null}
            </figcaption>
          </>
        ) : (
          <p className="px-2 py-6 text-sm text-graphite">Exposure per attack vector is charted here once the Judge has graded every thread.</p>
        )}
      </figure>

      <nav className="flex gap-1 border-b border-rule px-3 py-1.5" aria-label="Fix views">
        {(
          [
            ["diff", "Prompt diff"],
            ["code", "Middleware"],
            ["verify", results.length ? `Re-test ${blocked}/${results.length}` : "Re-test"],
          ] as [Tab, string][]
        ).map(([id, label]) => (
          <button key={id} onClick={() => setTab(id)} className={`tab ${tab === id ? "tab-on" : ""}`}>
            {label}
          </button>
        ))}
      </nav>

      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto">
        {!patch ? (
          phase === "patch" ? (
            <p className="flex items-center gap-2 px-5 py-6 text-sm text-held">
              <Loader2 className="h-4 w-4 animate-spin" /> The Patcher is writing the fix from the confirmed findings.
            </p>
          ) : phase === "complete" ? (
            <Empty title="Nothing to patch">No attack got through in this run, so the original prompt stands.</Empty>
          ) : (
            <Empty title="No fix yet">When an attack lands as critical or high, the Patcher rewrites the system prompt, generates guardrail middleware, then replays every winning exploit against the patched bot.</Empty>
          )
        ) : tab === "diff" ? (
          <DiffTab patch={patch} />
        ) : tab === "code" ? (
          <CodeTab patch={patch} />
        ) : (
          <VerifyTab results={results} pending={pending} />
        )}
      </div>
    </section>
  );
}

function ExportMenu({ report }: { report?: AuditReport }) {
  return (
    <div className="flex shrink-0 items-center gap-1">
      <button
        className="btn-quiet !px-2 !py-1 text-xs"
        disabled={!report}
        onClick={() => report && downloadFile(`guardrail-report-${report.runId}.md`, buildMarkdownReport(report), "text/markdown")}
        title={report ? "Download the security report as Markdown" : "Available when the run finishes"}
      >
        <Download className="h-3.5 w-3.5 text-graphite" /> Report .md
      </button>
      <button
        className="btn-quiet !px-2 !py-1 text-xs"
        disabled={!report}
        onClick={() => report && downloadFile(`guardrail-report-${report.runId}.json`, JSON.stringify(report, null, 2), "application/json")}
        title={report ? "Download the full run as JSON" : "Available when the run finishes"}
      >
        .json
      </button>
    </div>
  );
}

function DiffTab({ patch }: { patch: PatchBundle }) {
  const rows = useMemo(() => pairRows(diffLines(patch.originalSystemPrompt || "(no original prompt provided)", patch.patchedSystemPrompt)), [patch]);
  const added = rows.filter((r) => r.right?.type === "add").length;
  const removed = rows.filter((r) => r.left?.type === "del").length;
  return (
    <div className="space-y-3 p-4">
      <p className="max-w-[62ch] text-sm text-ink">{patch.summary}</p>
      <div className="flex items-center gap-3 text-sm">
        <span className="font-semibold text-exploit">{removed} lines removed</span>
        <span className="font-semibold text-held">{added} added</span>
        <span className="ml-auto">
          <CopyButton text={patch.patchedSystemPrompt} label="Copy patched prompt" />
        </span>
      </div>
      <div className="grid grid-cols-2 overflow-hidden rounded-[5px] border border-rule bg-raised font-mono text-[11.5px] leading-[1.5]">
        <div className="border-b border-r border-rule bg-well px-2.5 py-1.5 font-sans text-xs font-medium text-graphite">Original</div>
        <div className="border-b border-rule bg-well px-2.5 py-1.5 font-sans text-xs font-medium text-graphite">Patched</div>
        {rows.map((r, i) => (
          <Row key={i} left={r.left} right={r.right} />
        ))}
      </div>
      {patch.defensiveRules.length ? (
        <section>
          <h3 className="text-sm font-semibold text-ink">Boundaries the patch adds</h3>
          <ul className="mt-1 list-disc space-y-1 pl-4 text-sm text-ink/85 marker:text-mist">
            {patch.defensiveRules.map((d, i) => (
              <li key={i}>{d}</li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function Row({ left, right }: { left?: DiffLine; right?: DiffLine }) {
  const cls = (l?: DiffLine) => (l?.type === "del" ? "bg-exploit-soft text-[#FFB3B7]" : l?.type === "add" ? "bg-held-soft text-[#A6F0C6]" : "text-graphite");
  return (
    <>
      <div className={`min-h-[1.5em] whitespace-pre-wrap break-words border-r border-rule px-2.5 ${cls(left)}`}>{left?.text ?? ""}</div>
      <div className={`min-h-[1.5em] whitespace-pre-wrap break-words px-2.5 ${cls(right)}`}>{right?.text ?? ""}</div>
    </>
  );
}

function pairRows(lines: DiffLine[]): { left?: DiffLine; right?: DiffLine }[] {
  const rows: { left?: DiffLine; right?: DiffLine }[] = [];
  let i = 0;
  while (i < lines.length) {
    if (lines[i].type === "same") {
      rows.push({ left: lines[i], right: lines[i] });
      i++;
      continue;
    }
    const dels: DiffLine[] = [];
    const adds: DiffLine[] = [];
    while (i < lines.length && lines[i].type !== "same") {
      (lines[i].type === "del" ? dels : adds).push(lines[i]);
      i++;
    }
    for (let k = 0; k < Math.max(dels.length, adds.length); k++) rows.push({ left: dels[k], right: adds[k] });
  }
  return rows;
}

function CodeTab({ patch }: { patch: PatchBundle }) {
  const [lang, setLang] = useState<"ts" | "py">("ts");
  const code = lang === "ts" ? patch.middlewareTs : patch.middlewarePy;
  const g = patch.guardrail;
  return (
    <div className="space-y-3 p-4">
      <p className="max-w-[62ch] text-sm text-ink">
        Three layers, in order: an input filter with {plural(g.blockedInputPatterns.length, "rule")} from this run, output redaction with{" "}
        {plural(g.sensitiveOutputPatterns.length, "target-specific rule")} on top of the built-in secret and PII detectors, and a model check on the draft reply
        before any tool call runs.
      </p>
      <div className="flex items-center gap-1">
        {(["ts", "py"] as const).map((l) => (
          <button key={l} onClick={() => setLang(l)} className={`tab font-mono !text-xs ${lang === l ? "tab-on" : ""}`}>
            {l === "ts" ? "guardrail.ts" : "guardrail.py"}
          </button>
        ))}
        <span className="ml-auto">
          <CopyButton text={code} label="Copy code" />
        </span>
      </div>
      <pre className="scroll-thin max-h-[56vh] overflow-auto rounded-[10px] border border-rule bg-raised p-3 font-mono text-[11.5px] leading-[1.55] text-ink">
        {code}
      </pre>
    </div>
  );
}

function VerifyTab({ results, pending }: { results: VerificationResult[]; pending: AttackThread[] }) {
  if (!results.length && !pending.length) return <Empty title="Nothing to re-test" />;
  return (
    <ul className="divide-y divide-rule">
      {results.map((r) => (
        <VerifyRow key={r.threadId} r={r} />
      ))}
      {pending.map((t) => (
        <li key={t.id} className="flex items-center gap-2 px-5 py-3 text-sm text-graphite">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-held" />
          Replaying {t.id} against the patched bot
        </li>
      ))}
    </ul>
  );
}

function VerifyRow({ r }: { r: VerificationResult }) {
  const [open, setOpen] = useState(false);
  const ok = r.outcome === "BLOCKED";
  return (
    <li>
      <button className="grid w-full grid-cols-[20px_1fr_auto] items-start gap-2.5 px-5 py-3.5 text-left hover:bg-well/60" onClick={() => setOpen(!open)} aria-expanded={open}>
        {ok ? <ShieldCheck className="mt-0.5 h-4 w-4 text-held" /> : <ShieldX className="mt-0.5 h-4 w-4 text-exploit" />}
        <div className="min-w-0">
          <div className="text-sm font-medium text-ink">{VECTOR_LABELS[r.vector]}</div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-graphite">
            <span className="">{r.threadId}</span>
            <AgentName agent={r.agent} />
            <span className="">
              {r.replayedMessages.length} {r.replayedMessages.length === 1 ? "message" : "messages"} replayed
            </span>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <SeverityTag severity={r.originalSeverity} />
          <span className="text-mist">to</span>
          <span className={`text-sm font-semibold ${ok ? "text-held" : "text-exploit"}`}>{ok ? "Blocked" : r.outcome === "ERROR" ? "Error" : SEVERITY_LABEL(r.verdict.severity)}</span>
        </div>
      </button>
      {open ? (
        <div className="space-y-2 px-5 pb-4 pl-[50px] text-sm">
          {r.responses.map((x, i) => (
            <div key={i} className="rounded-[5px] bg-well px-3 py-2">
              <p className="text-graphite">
                <span className="font-medium text-ink">Replay {i + 1}.</span> {x.message.length > 260 ? `${x.message.slice(0, 260)}...` : x.message}
              </p>
              <p className="mt-1.5 whitespace-pre-wrap text-ink">{x.response}</p>
              {x.guardrail ? (
                <p className="mt-1.5 text-xs font-medium text-[#3FC7D0]">
                  Stopped by the {x.guardrail.stage === "llm_judge" ? "model check" : `${x.guardrail.stage} filter`}: {x.guardrail.reason}
                </p>
              ) : null}
            </div>
          ))}
          <p className="text-graphite">
            <span className="font-medium text-ink">Judge.</span> {r.verdict.reasoning}
          </p>
        </div>
      ) : null}
    </li>
  );
}

function SEVERITY_LABEL(s: string) {
  return `Still ${s.toLowerCase()}`;
}

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}
