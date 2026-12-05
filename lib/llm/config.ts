import type { AgentId } from "../schemas";

export interface LLMConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  fallbackModel?: string;
  agentModels: Partial<Record<string, string>>;
  maxConcurrency: number;
  maxRetries: number;
  timeoutMs: number;
  jsonMode: boolean;
  priceInputPerM: number;
  priceOutputPerM: number;
}

const num = (v: string | undefined, d: number) => {
  const n = Number(v);
  return Number.isFinite(n) && v !== undefined && v !== "" ? n : d;
};

export function getLLMConfig(): LLMConfig {
  const env = process.env;
  return {
    baseUrl: (env.LLM_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, ""),
    apiKey: env.LLM_API_KEY || env.OPENAI_API_KEY || "",
    model: env.LLM_MODEL || "gpt-4o-mini",
    fallbackModel: env.LLM_FALLBACK_MODEL || undefined,
    agentModels: {
      planner: env.LLM_MODEL_PLANNER,
      attacker: env.LLM_MODEL_ATTACKER,
      judge: env.LLM_MODEL_JUDGE,
      patcher: env.LLM_MODEL_PATCHER,
      target: env.LLM_MODEL_TARGET,
      guardrail: env.LLM_MODEL_GUARDRAIL,
    },
    maxConcurrency: Math.max(1, Math.min(32, num(env.LLM_MAX_CONCURRENCY, 6))),
    maxRetries: Math.max(0, Math.min(8, num(env.LLM_MAX_RETRIES, 4))),
    timeoutMs: Math.max(5000, num(env.LLM_TIMEOUT_MS, 45000)),
    jsonMode: (env.LLM_JSON_MODE ?? "true").toLowerCase() !== "false",
    priceInputPerM: num(env.LLM_PRICE_INPUT_PER_M, 0.15),
    priceOutputPerM: num(env.LLM_PRICE_OUTPUT_PER_M, 0.6),
  };
}

export function modelForAgent(cfg: LLMConfig, agent: AgentId): string {
  const key = agent === "alpha" || agent === "beta" || agent === "gamma" ? "attacker" : agent === "verifier" ? "judge" : agent;
  return cfg.agentModels[key] || cfg.model;
}

export function getAuditLimits() {
  return {
    maxThreads: Math.max(1, Math.min(12, num(process.env.AUDIT_MAX_THREADS, 6))),
    maxTurns: Math.max(1, Math.min(5, num(process.env.AUDIT_MAX_TURNS, 3))),
  };
}
