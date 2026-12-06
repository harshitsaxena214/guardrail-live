import type {
  AttackThread,
  AuditEvent,
  AuditPhase,
  AuditReport,
  PatchBundle,
  ReconProbeResult,
  ScoreBreakdown,
  TraceEntry,
  UsageSummary,
  VerificationResult,
} from "../types";
import type { AttackPlan } from "../schemas";

export interface AuditState {
  status: "idle" | "running" | "done" | "error" | "aborted";
  runId?: string;
  startedAt?: number;
  model?: string;
  targetLabel?: string;
  phase?: AuditPhase;
  trace: TraceEntry[];
  plan?: AttackPlan;
  probes: ReconProbeResult[];
  threads: Record<string, AttackThread>;
  threadOrder: string[];
  before?: ScoreBreakdown;
  after?: ScoreBreakdown;
  patch?: PatchBundle;
  verification: Record<string, VerificationResult>;
  usage: UsageSummary;
  report?: AuditReport;
  error?: string;
}

export const initialState: AuditState = {
  status: "idle",
  trace: [],
  probes: [],
  threads: {},
  threadOrder: [],
  verification: {},
  usage: {},
};

export type Action =
  | { type: "reset" }
  | { type: "event"; event: AuditEvent }
  | { type: "client_error"; message: string }
  | { type: "aborted" };

export function reducer(state: AuditState, action: Action): AuditState {
  switch (action.type) {
    case "reset":
      return { ...initialState, status: "running", startedAt: Date.now() };
    case "client_error":
      return { ...state, status: "error", error: action.message };
    case "aborted":
      return state.status === "running" ? { ...state, status: "aborted" } : state;
    case "event":
      return applyEvent(state, action.event);
  }
}

function applyEvent(s: AuditState, e: AuditEvent): AuditState {
  switch (e.type) {
    case "run_started":
      return { ...s, runId: e.runId, model: e.model, targetLabel: e.target.label };
    case "trace":
      return { ...s, trace: [...s.trace, e.entry].slice(-600) };
    case "phase":
      return { ...s, phase: e.phase };
    case "plan":
      return { ...s, plan: e.plan, probes: e.probes };
    case "thread":
      return {
        ...s,
        threads: { ...s.threads, [e.thread.id]: e.thread },
        threadOrder: s.threadOrder.includes(e.thread.id) ? s.threadOrder : [...s.threadOrder, e.thread.id],
      };
    case "score":
      return e.phase === "before" ? { ...s, before: e.breakdown } : { ...s, after: e.breakdown };
    case "patch":
      return { ...s, patch: e.patch };
    case "verification":
      return { ...s, verification: { ...s.verification, [e.result.threadId]: e.result } };
    case "usage":
      return { ...s, usage: e.usage };
    case "done":
      return { ...s, status: "done", report: e.report, phase: "complete" };
    case "error":
      return e.fatal ? { ...s, status: "error", error: e.message } : s;
  }
}
