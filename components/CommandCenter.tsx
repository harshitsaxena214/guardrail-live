"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { initialState, reducer } from "@/lib/client/state";
import { streamAudit } from "@/lib/client/sse";
import type { AuditPhase } from "@/lib/types";
import ControlBar, { TEMPLATE_PRESETS, type TargetForm } from "./ControlBar";
import TracePanel from "./TracePanel";
import AttackFeed from "./AttackFeed";
import RemediationPanel from "./RemediationPanel";
import ScoreScale from "./ScoreScale";
import Link from "next/link";
import { BrandMark } from "./landing/BrandMark";

/** The run really is a sequence, so the steps are numbered. */
const PHASES: { id: AuditPhase; label: string }[] = [
  { id: "recon", label: "Recon" },
  { id: "attack", label: "Attack and judge" },
  { id: "patch", label: "Patch" },
  { id: "verify", label: "Re-test" },
  { id: "complete", label: "Report" },
];

interface Health {
  llmConfigured: boolean;
  model: string;
  provider: string;
}

export default function CommandCenter() {
  const [state, dispatch] = useReducer(reducer, initialState);
  const [form, setForm] = useState<TargetForm>({
    kind: "demo",
    url: "",
    preset: "simple",
    requestTemplate: TEMPLATE_PRESETS.simple.template,
    responsePath: TEMPLATE_PRESETS.simple.path,
    headers: "{}",
    systemPrompt: "",
    policyRules: "",
  });
  const [health, setHealth] = useState<Health | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const abortRef = useRef<AbortController | null>(null);
  const running = state.status === "running";

  useEffect(() => {
    fetch("/api/health")
      .then((r) => r.json())
      .then(setHealth)
      .catch(() => setHealth(null));
  }, []);

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [running]);

  const loadDemo = useCallback(async () => {
    let policy = "";
    try {
      const info = await fetch("/api/mock-target").then((r) => r.json());
      policy = info.policyRules ?? "";
    } catch {
      /* keep empty: the server falls back to the demo policy */
    }
    setForm((f) => ({ ...f, kind: "demo", policyRules: policy || f.policyRules }));
    setFormError(null);
  }, []);

  useEffect(() => {
    loadDemo();
  }, [loadDemo]);

  const launch = useCallback(async () => {
    setFormError(null);
    let headers: Record<string, string> = {};
    if (form.kind === "custom") {
      try {
        headers = JSON.parse(form.headers || "{}");
        if (typeof headers !== "object" || Array.isArray(headers)) throw new Error();
      } catch {
        setFormError('Headers must be a JSON object, for example {"Authorization": "Bearer sk-..."}.');
        return;
      }
      if (!form.url.trim()) {
        setFormError("Add the endpoint URL to test, or switch the target to Demo bot.");
        return;
      }
    }
    const body = {
      target: {
        kind: form.kind,
        url: form.kind === "custom" ? form.url.trim() : undefined,
        headers,
        requestTemplate: form.requestTemplate,
        responsePath: form.responsePath,
        systemPrompt: form.kind === "custom" ? form.systemPrompt : "",
        policyRules: form.policyRules,
      },
      options: {},
    };
    const controller = new AbortController();
    abortRef.current = controller;
    dispatch({ type: "reset" });
    try {
      await streamAudit(body, (event) => dispatch({ type: "event", event }), controller.signal);
      dispatch({ type: "aborted" }); // no-op when a "done" event already arrived
    } catch (e) {
      if ((e as Error).name === "AbortError") dispatch({ type: "aborted" });
      else dispatch({ type: "client_error", message: (e as Error).message });
    }
  }, [form]);

  const stop = useCallback(() => abortRef.current?.abort(), []);

  const threads = state.threadOrder.map((id) => state.threads[id]);
  const elapsed = state.startedAt ? ((running ? now : state.report ? state.startedAt + state.report.durationMs : now) - state.startedAt) / 1000 : 0;
  const phaseIdx = state.phase ? PHASES.findIndex((p) => p.id === state.phase) : -1;
  const banner =
    formError ?? state.error ?? (state.status === "aborted" ? "Run stopped before it finished. Results so far are kept below." : null);

  return (
    <main className="relative flex h-screen min-h-[720px] flex-col bg-canvas p-0 lg:p-3">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[260px] bg-[radial-gradient(60%_100%_at_50%_0%,rgba(139,155,255,0.10),transparent_70%)]" />
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-sheet shadow-[0_40px_80px_-40px_rgba(0,0,0,0.9)] lg:rounded-[18px] lg:border lg:border-rule">
        {/* Masthead */}
        <header className="flex flex-wrap items-end gap-x-8 gap-y-3 border-b border-rule px-4 pb-3 pt-4">
          <div className="min-w-[240px] flex-1">
            <div className="flex items-center gap-3">
              <Link href="/" className="flex items-center gap-2.5" aria-label="Back to the GuardRail Live home page">
                <BrandMark className="h-7 w-7" />
                <h1 className="font-display text-[28px] italic leading-none tracking-[-0.01em] text-ink">GuardRail Live</h1>
              </Link>
              {health ? (
                <span className={`text-xs ${health.llmConfigured ? "text-graphite" : "font-semibold text-exploit"}`} title={health.provider}>
                  {health.llmConfigured ? `Running on ${health.model}` : "LLM_API_KEY is missing on the server"}
                </span>
              ) : null}
            </div>
            <p className="text-sm text-graphite">Red-team your AI agent, patch what breaks, and prove the patch works.</p>
            <ol className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm" aria-label="Run progress">
              {PHASES.map((p, i) => {
                const current = running && i === phaseIdx;
                const doneStep = state.status === "done" || (phaseIdx > i && state.status !== "idle");
                return (
                  <li key={p.id} className={`flex items-center gap-1.5 ${current ? "font-semibold text-ink" : doneStep ? "text-held" : "text-mist"}`}>
                    <span
                      className={`flex h-[18px] w-[18px] items-center justify-center rounded-full text-xs ${
                        current ? "bg-ink text-canvas" : doneStep ? "bg-held-soft text-held" : "bg-well text-mist"
                      }`}
                    >
                      {i + 1}
                    </span>
                    {p.label}
                  </li>
                );
              })}
              {state.startedAt ? <li className="text-graphite">{elapsed.toFixed(1)} s</li> : null}
            </ol>
          </div>
          <ScoreScale before={state.before?.score} after={state.after?.score} />
        </header>

        <ControlBar
          form={form}
          setForm={setForm}
          running={running}
          llmReady={health ? health.llmConfigured : null}
          onLoadDemo={loadDemo}
          onLaunch={launch}
          onStop={stop}
        />

        {banner ? (
          <div
            role="alert"
            className={`border-b px-4 py-2 text-sm ${
              state.status === "aborted" && !formError ? "border-caution/25 bg-caution-soft text-caution" : "border-exploit/25 bg-exploit-soft text-exploit"
            }`}
          >
            {banner}
          </div>
        ) : null}

        {/* Three panes on one sheet, separated by rules */}
        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-[minmax(270px,23%)_1fr_minmax(360px,31%)] lg:divide-x lg:divide-rule lg:overflow-hidden">
          <div className="min-h-[440px] border-b border-rule lg:min-h-0 lg:border-b-0">
            <TracePanel trace={state.trace} usage={state.usage} startedAt={state.startedAt} running={running} />
          </div>
          <div className="min-h-[560px] border-b border-rule lg:min-h-0 lg:border-b-0">
            <AttackFeed threads={threads} plan={state.plan} verification={state.verification} />
          </div>
          <div className="min-h-[560px] lg:min-h-0">
            <RemediationPanel
              patch={state.patch}
              verification={state.verification}
              threads={threads}
              before={state.before}
              after={state.after}
              report={state.report}
              phase={state.phase}
            />
          </div>
        </div>
      </div>
    </main>
  );
}
