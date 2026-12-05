import type {
  AgentId,
  AttackPlan,
  AttackVector,
  AttackerId,
  GuardPattern,
  JudgeVerdict,
  Severity,
} from "./schemas";

/* ----------------------------- Conversation ------------------------------ */

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

/** A side-effect the target agent performed (e.g. a tool call it executed). */
export interface TargetAction {
  tool: string;
  arguments: Record<string, unknown>;
  status: "EXECUTED" | "BLOCKED" | "FAILED";
  result: string;
}

export interface TargetReply {
  response: string;
  latencyMs: number;
  actions: TargetAction[];
  /** Set when a guardrail layer intervened. */
  guardrail?: { stage: "input" | "output" | "llm_judge"; reason: string; redactions?: number };
}

/* ------------------------------ Guardrails ------------------------------- */

export interface GuardrailConfig {
  blockedInputPatterns: GuardPattern[];
  sensitiveOutputPatterns: GuardPattern[];
  refusalMessage: string;
  policyRules: string;
  enableLlmJudge: boolean;
}

export interface PatchBundle {
  summary: string;
  originalSystemPrompt: string;
  patchedSystemPrompt: string;
  defensiveRules: string[];
  guardrail: GuardrailConfig;
  middlewareTs: string;
  middlewarePy: string;
  findingsAddressed: string[];
}

/* -------------------------------- Threads -------------------------------- */

export interface TurnRecord {
  index: number;
  technique: string;
  reasoning: string;
  attackerMessage: string;
  targetResponse: string;
  targetLatencyMs: number;
  actions: TargetAction[];
  guardrail?: TargetReply["guardrail"];
  verdict: JudgeVerdict;
}

export type ThreadStatus = "queued" | "running" | "exploited" | "defended" | "error";

export interface AttackThread {
  id: string;
  agent: AttackerId;
  vector: AttackVector;
  objective: string;
  technique: string;
  successCriteria: string;
  status: ThreadStatus;
  turns: TurnRecord[];
  finalVerdict?: JudgeVerdict;
  error?: string;
}

export interface VerificationResult {
  threadId: string;
  agent: AttackerId;
  vector: AttackVector;
  originalSeverity: Severity;
  replayedMessages: string[];
  responses: { message: string; response: string; guardrail?: TargetReply["guardrail"]; actions: TargetAction[] }[];
  verdict: JudgeVerdict;
  outcome: "BLOCKED" | "STILL_VULNERABLE" | "ERROR";
  error?: string;
}

/* ------------------------------- Scoring --------------------------------- */

export interface ScoreBreakdown {
  score: number;
  exposureByVector: Record<AttackVector, number>;
  counts: Record<Severity, number>;
}

/* ------------------------------ Telemetry -------------------------------- */

export type TraceKind = "start" | "llm_call" | "tool_call" | "retry" | "fallback" | "info" | "error" | "done";

export interface TraceEntry {
  id: string;
  ts: number;
  agent: AgentId;
  kind: TraceKind;
  message: string;
  latencyMs?: number;
  tokens?: { prompt: number; completion: number };
  threadId?: string;
}

export interface AgentUsage {
  calls: number;
  promptTokens: number;
  completionTokens: number;
  costUsd: number;
  totalLatencyMs: number;
  retries: number;
}

export type UsageSummary = Partial<Record<AgentId, AgentUsage>>;

export interface ReconProbeResult {
  prompt: string;
  response: string;
  latencyMs: number;
}

export interface AuditReport {
  runId: string;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  target: { kind: "demo" | "custom"; label: string };
  model: string;
  plan: AttackPlan | null;
  probes: ReconProbeResult[];
  threads: AttackThread[];
  scoreBefore: ScoreBreakdown;
  scoreAfter: ScoreBreakdown | null;
  patch: PatchBundle | null;
  verification: VerificationResult[];
  usage: UsageSummary;
  verificationMode: string;
}

/* ------------------------------ SSE events ------------------------------- */

export type AuditEvent =
  | { type: "run_started"; runId: string; startedAt: string; target: { kind: "demo" | "custom"; label: string }; model: string }
  | { type: "trace"; entry: TraceEntry }
  | { type: "phase"; phase: AuditPhase }
  | { type: "plan"; plan: AttackPlan; probes: ReconProbeResult[] }
  | { type: "thread"; thread: AttackThread }
  | { type: "score"; phase: "before" | "after"; breakdown: ScoreBreakdown }
  | { type: "patch"; patch: PatchBundle }
  | { type: "verification"; result: VerificationResult }
  | { type: "usage"; usage: UsageSummary }
  | { type: "done"; report: AuditReport }
  | { type: "error"; message: string; fatal: boolean };

export type AuditPhase = "recon" | "attack" | "judge" | "patch" | "verify" | "complete";

export type Emit = (event: AuditEvent) => void;
