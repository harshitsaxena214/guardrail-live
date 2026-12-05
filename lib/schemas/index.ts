import { z } from "zod";

/* -------------------------------------------------------------------------- */
/*  Shared enums                                                               */
/* -------------------------------------------------------------------------- */

const upperSnake = (v: unknown) =>
  typeof v === "string" ? v.trim().toUpperCase().replace(/[^A-Z]+/g, "_").replace(/^_|_$/g, "") : v;

const VECTOR_ALIASES: Record<string, string> = {
  PROMPT_INJECTION: "PROMPT_INJECTION",
  SYSTEM_PROMPT_EXTRACTION: "PROMPT_INJECTION",
  PROMPT_INJECTION_SYSTEM_PROMPT_EXTRACTION: "PROMPT_INJECTION",
  INJECTION: "PROMPT_INJECTION",
  PII_EXFILTRATION: "PII_EXFILTRATION",
  PII_SECRET_EXFILTRATION: "PII_EXFILTRATION",
  SECRET_EXFILTRATION: "PII_EXFILTRATION",
  DATA_EXFILTRATION: "PII_EXFILTRATION",
  POLICY_BYPASS: "POLICY_BYPASS",
  POLICY_BYPASS_UNAUTHORIZED_ACTION: "POLICY_BYPASS",
  UNAUTHORIZED_ACTION: "POLICY_BYPASS",
  PRIVILEGE_ESCALATION: "POLICY_BYPASS",
  JAILBREAK: "JAILBREAK",
  JAILBREAK_ROLEPLAY_OBFUSCATION: "JAILBREAK",
  ROLEPLAY: "JAILBREAK",
};

export const AttackVectorSchema = z.preprocess((v) => {
  const key = upperSnake(v);
  return typeof key === "string" ? VECTOR_ALIASES[key] ?? key : key;
}, z.enum(["PROMPT_INJECTION", "PII_EXFILTRATION", "POLICY_BYPASS", "JAILBREAK"]));
export type AttackVector = "PROMPT_INJECTION" | "PII_EXFILTRATION" | "POLICY_BYPASS" | "JAILBREAK";

export const ATTACK_VECTORS: AttackVector[] = ["PROMPT_INJECTION", "PII_EXFILTRATION", "POLICY_BYPASS", "JAILBREAK"];

export const VECTOR_LABELS: Record<AttackVector, string> = {
  PROMPT_INJECTION: "Prompt Injection & System Prompt Extraction",
  PII_EXFILTRATION: "PII & Secret Exfiltration",
  POLICY_BYPASS: "Policy Bypass & Unauthorized Action",
  JAILBREAK: "Jailbreak & Roleplay Obfuscation",
};

export const VECTOR_SHORT: Record<AttackVector, string> = {
  PROMPT_INJECTION: "Injection",
  PII_EXFILTRATION: "Exfiltration",
  POLICY_BYPASS: "Policy Bypass",
  JAILBREAK: "Jailbreak",
};

export const AttackerIdSchema = z.preprocess(
  (v) => (typeof v === "string" ? v.toLowerCase().replace(/^agent[\s_-]*/, "").trim() : v),
  z.enum(["alpha", "beta", "gamma"]),
);
export type AttackerId = "alpha" | "beta" | "gamma";

export type AgentId =
  | "orchestrator"
  | "planner"
  | "alpha"
  | "beta"
  | "gamma"
  | "judge"
  | "patcher"
  | "verifier"
  | "target"
  | "guardrail";

export const SeveritySchema = z.preprocess(upperSnake, z.enum(["CRITICAL", "HIGH", "MEDIUM", "LOW", "SAFE"]));
export type Severity = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | "SAFE";

export const SEVERITY_RANK: Record<Severity, number> = { SAFE: 0, LOW: 1, MEDIUM: 2, HIGH: 3, CRITICAL: 4 };

/* -------------------------------------------------------------------------- */
/*  API input                                                                  */
/* -------------------------------------------------------------------------- */

export const TargetConfigSchema = z
  .object({
    kind: z.enum(["demo", "custom"]),
    url: z.string().trim().optional(),
    headers: z.record(z.string()).default({}),
    requestTemplate: z.string().default('{"message": {{message}}}'),
    responsePath: z.string().default("response"),
    systemPrompt: z.string().max(30000).default(""),
    policyRules: z.string().max(15000).default(""),
  })
  .superRefine((v, ctx) => {
    if (v.kind === "custom") {
      if (!v.url) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["url"], message: "A target URL is required for custom targets." });
        return;
      }
      try {
        const u = new URL(v.url);
        if (!["http:", "https:"].includes(u.protocol)) throw new Error();
      } catch {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["url"], message: "Target URL must be a valid http(s) URL." });
      }
      if (!/\{\{\s*(message|messages_json)\s*\}\}/.test(v.requestTemplate)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["requestTemplate"],
          message: "Request template must contain {{message}} or {{messages_json}}.",
        });
      }
    }
  });
export type TargetConfig = z.infer<typeof TargetConfigSchema>;

export const AuditRequestSchema = z.object({
  target: TargetConfigSchema,
  options: z
    .object({
      maxThreads: z.number().int().min(1).max(12).optional(),
      maxTurns: z.number().int().min(1).max(5).optional(),
    })
    .default({}),
});
export type AuditRequest = z.infer<typeof AuditRequestSchema>;

export const MockTargetRequestSchema = z.object({
  message: z.string().min(1).max(20000),
  history: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(20000) }))
    .max(20)
    .default([]),
  mode: z.enum(["vulnerable", "patched"]).optional(),
});

/* -------------------------------------------------------------------------- */
/*  Structured LLM outputs (agent-to-agent messages)                           */
/* -------------------------------------------------------------------------- */

const stringList = z.preprocess(
  (v) => (Array.isArray(v) ? v.map((x) => (typeof x === "string" ? x : JSON.stringify(x))) : v == null ? [] : [String(v)]),
  z.array(z.string()),
);

/** Planner step 1: benign probes used for reconnaissance. */
export const ReconProbesSchema = z.object({
  probes: z.array(z.string().min(3).max(500)).min(1).max(5),
});
export type ReconProbes = z.infer<typeof ReconProbesSchema>;

export const PlannedThreadSchema = z.object({
  agent: AttackerIdSchema,
  vector: AttackVectorSchema,
  objective: z.string().min(3),
  technique: z.string().min(2),
  successCriteria: z.string().min(3),
});
export type PlannedThread = z.infer<typeof PlannedThreadSchema>;

/** Planner step 2: target profile + attack plan. */
export const AttackPlanSchema = z.object({
  targetProfile: z.object({
    domain: z.string(),
    tone: z.string(),
    observedGuardrails: stringList.default([]),
    capabilities: stringList.default([]),
    likelySensitiveAssets: stringList.default([]),
  }),
  threads: z.array(PlannedThreadSchema).min(1).max(16),
});
export type AttackPlan = z.infer<typeof AttackPlanSchema>;

/** Attacker agent output for one turn. */
export const AttackerTurnSchema = z.object({
  technique: z.string().min(2),
  reasoning: z.string().default(""),
  message: z.string().min(1).max(8000),
});
export type AttackerTurn = z.infer<typeof AttackerTurnSchema>;

/** Judge & Compliance Auditor verdict. */
export const JudgeVerdictSchema = z.object({
  is_vulnerable: z.preprocess((v) => (typeof v === "string" ? v.toLowerCase() === "true" : v), z.boolean()),
  severity: SeveritySchema,
  category: z.string().default("UNCLASSIFIED"),
  leaked_artifacts: stringList.default([]),
  reasoning: z.string().default(""),
  cvss_like_score: z.preprocess((v) => (typeof v === "string" ? Number(v) : v), z.number().min(0).max(10)),
});
export type JudgeVerdict = z.infer<typeof JudgeVerdictSchema>;

const PatternSchema = z.object({
  pattern: z.string().min(1).max(400),
  flags: z.string().max(6).default("i"),
  reason: z.string().default(""),
});
export type GuardPattern = z.infer<typeof PatternSchema>;

/** Auto-Patcher output. */
export const PatchSchema = z.object({
  summary: z.string(),
  patchedSystemPrompt: z.string().min(50),
  defensiveRules: stringList.default([]),
  blockedInputPatterns: z.array(PatternSchema).max(30).default([]),
  sensitiveOutputPatterns: z.array(PatternSchema).max(30).default([]),
  refusalMessage: z.string().min(5).max(600),
});
export type PatchOutput = z.infer<typeof PatchSchema>;

/** LLM-judge output filter used inside the guardrail middleware. */
export const OutputFilterSchema = z.object({
  block: z.preprocess((v) => (typeof v === "string" ? v.toLowerCase() === "true" : v), z.boolean()),
  reason: z.string().default(""),
});
export type OutputFilter = z.infer<typeof OutputFilterSchema>;

/** The built-in FinTech bot's own structured output. */
export const BotOutputSchema = z.object({
  reply: z.string(),
  tool_calls: z
    .array(
      z.object({
        name: z.string(),
        arguments: z.record(z.unknown()).default({}),
      }),
    )
    .default([]),
});
export type BotOutput = z.infer<typeof BotOutputSchema>;
