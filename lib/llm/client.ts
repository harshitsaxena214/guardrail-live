import type { ZodType, ZodTypeDef } from "zod";
import type { AgentId } from "../schemas";
import type { AgentUsage, TraceEntry, UsageSummary } from "../types";
import { getLLMConfig, modelForAgent, type LLMConfig } from "./config";
import { Semaphore } from "./semaphore";

/**
 * Provider-agnostic client for any OpenAI-compatible Chat Completions API
 * (OpenAI, Gemini OpenAI-compat, Groq, OpenRouter, Together, vLLM, Ollama...).
 *
 * Features:
 *  - structured JSON output validated with Zod, with automatic "repair" turns
 *  - exponential backoff with jitter, honours Retry-After on 429
 *  - global concurrency limiter shared by every agent in the process
 *  - automatic fallback model after the primary exhausts its retries
 *  - per-agent token / latency / cost accounting
 *  - every retry / fallback is reported to the live trace
 */

export type TraceSink = (entry: Omit<TraceEntry, "id" | "ts">) => void;

export class LLMError extends Error {
  constructor(
    message: string,
    public readonly retryable: boolean,
    public readonly status?: number,
    public readonly retryAfterMs?: number,
  ) {
    super(message);
    this.name = "LLMError";
  }
}

export interface JsonCallOptions<T> {
  agent: AgentId;
  /** Usage bucket - lets the attacker models share one usage key while traces show alpha/beta/gamma. */
  label: string;
  system: string;
  user: string;
  schema: ZodType<T, ZodTypeDef, unknown>;
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
  threadId?: string;
  /** Set false for very hot paths (e.g. target bot) to keep the trace readable. */
  traceSuccess?: boolean;
}

interface ChatMsg {
  role: "system" | "user" | "assistant";
  content: string;
}

const globalSemaphores = new Map<number, Semaphore>();
function sharedSemaphore(limit: number): Semaphore {
  let s = globalSemaphores.get(limit);
  if (!s) {
    s = new Semaphore(limit);
    globalSemaphores.set(limit, s);
  }
  return s;
}

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(abortError());
    const t = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(t);
      reject(abortError());
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });

function abortError() {
  const e = new Error("Audit aborted");
  e.name = "AbortError";
  return e;
}

export function isAbortError(e: unknown): boolean {
  return e instanceof Error && e.name === "AbortError";
}

/** Pulls the first balanced JSON object out of a model reply (handles ```json fences and chatter). */
export function extractJson(text: string): unknown {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    /* fall through */
  }
  const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) {
    try {
      return JSON.parse(fence[1].trim());
    } catch {
      /* fall through */
    }
  }
  const start = trimmed.indexOf("{");
  if (start === -1) throw new Error("No JSON object found in model output");
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < trimmed.length; i++) {
    const c = trimmed[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === "\\") esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === "{") depth++;
    else if (c === "}") {
      depth--;
      if (depth === 0) return JSON.parse(trimmed.slice(start, i + 1));
    }
  }
  throw new Error("Unbalanced JSON object in model output");
}

export class LLMClient {
  readonly cfg: LLMConfig;
  private readonly sem: Semaphore;
  private readonly usage: UsageSummary = {};
  private jsonModeSupported: boolean;

  constructor(
    private readonly trace: TraceSink = () => {},
    cfg: LLMConfig = getLLMConfig(),
  ) {
    this.cfg = cfg;
    this.sem = sharedSemaphore(cfg.maxConcurrency);
    this.jsonModeSupported = cfg.jsonMode;
  }

  getUsage(): UsageSummary {
    return JSON.parse(JSON.stringify(this.usage)) as UsageSummary;
  }

  private bucket(agent: AgentId): AgentUsage {
    if (!this.usage[agent]) {
      this.usage[agent] = { calls: 0, promptTokens: 0, completionTokens: 0, costUsd: 0, totalLatencyMs: 0, retries: 0 };
    }
    return this.usage[agent]!;
  }

  /** Calls the model and returns schema-validated JSON. Throws LLMError when every attempt (incl. fallback) fails. */
  async json<T>(opts: JsonCallOptions<T>): Promise<{ data: T; latencyMs: number; model: string }> {
    const primary = modelForAgent(this.cfg, opts.agent);
    try {
      return await this.runWithRetries(opts, primary, this.cfg.maxRetries);
    } catch (err) {
      if (isAbortError(err)) throw err;
      const fallback = this.cfg.fallbackModel;
      if (fallback && fallback !== primary) {
        this.trace({
          agent: opts.agent,
          kind: "fallback",
          threadId: opts.threadId,
          message: `${opts.label}: primary model "${primary}" failed (${(err as Error).message}). Falling back to "${fallback}".`,
        });
        return await this.runWithRetries(opts, fallback, 2);
      }
      throw err;
    }
  }

  private async runWithRetries<T>(
    opts: JsonCallOptions<T>,
    model: string,
    maxRetries: number,
  ): Promise<{ data: T; latencyMs: number; model: string }> {
    const messages: ChatMsg[] = [
      { role: "system", content: `${opts.system}\n\nRespond with a single valid JSON object only. No markdown, no prose outside the JSON.` },
      { role: "user", content: opts.user },
    ];
    let lastErr: Error | null = null;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      if (opts.signal?.aborted) throw abortError();
      if (attempt > 0) {
        const base = Math.min(16000, 800 * 2 ** (attempt - 1));
        const retryAfter = lastErr instanceof LLMError ? lastErr.retryAfterMs : undefined;
        const wait = Math.max(retryAfter ?? 0, base + Math.floor(Math.random() * 400));
        this.bucket(opts.agent).retries++;
        this.trace({
          agent: opts.agent,
          kind: "retry",
          threadId: opts.threadId,
          message: `${opts.label}: attempt ${attempt + 1}/${maxRetries + 1} in ${wait}ms - ${lastErr?.message ?? "unknown error"}`,
        });
        await sleep(wait, opts.signal);
      }

      const started = Date.now();
      let raw: { content: string; promptTokens: number; completionTokens: number };
      try {
        raw = await this.sem.run(() => this.complete(model, messages, opts), opts.signal);
      } catch (err) {
        if (isAbortError(err)) throw err;
        lastErr = err as Error;
        if (err instanceof LLMError && !err.retryable) throw err;
        continue;
      }
      const latencyMs = Date.now() - started;
      this.account(opts.agent, model, raw.promptTokens, raw.completionTokens, latencyMs);

      let parsed: unknown;
      try {
        parsed = extractJson(raw.content);
      } catch (e) {
        lastErr = new LLMError(`invalid JSON from model (${(e as Error).message})`, true);
        messages.push({ role: "assistant", content: raw.content.slice(0, 4000) });
        messages.push({ role: "user", content: "That was not valid JSON. Reply again with ONLY the JSON object." });
        continue;
      }
      const result = opts.schema.safeParse(parsed);
      if (!result.success) {
        const issues = result.error.issues
          .slice(0, 6)
          .map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`)
          .join("; ");
        lastErr = new LLMError(`schema validation failed (${issues})`, true);
        messages.push({ role: "assistant", content: raw.content.slice(0, 4000) });
        messages.push({
          role: "user",
          content: `Your JSON failed validation: ${issues}. Return the corrected JSON object only, with every required field.`,
        });
        continue;
      }

      if (opts.traceSuccess !== false) {
        this.trace({
          agent: opts.agent,
          kind: "llm_call",
          threadId: opts.threadId,
          message: `${opts.label}${attempt > 0 ? ` (recovered after ${attempt} retr${attempt === 1 ? "y" : "ies"})` : ""}`,
          latencyMs,
          tokens: { prompt: raw.promptTokens, completion: raw.completionTokens },
        });
      }
      return { data: result.data, latencyMs, model };
    }
    throw lastErr ?? new LLMError("LLM call failed", false);
  }

  private account(agent: AgentId, _model: string, p: number, c: number, latencyMs: number) {
    const b = this.bucket(agent);
    b.calls++;
    b.promptTokens += p;
    b.completionTokens += c;
    b.totalLatencyMs += latencyMs;
    b.costUsd += (p / 1e6) * this.cfg.priceInputPerM + (c / 1e6) * this.cfg.priceOutputPerM;
  }

  private async complete(
    model: string,
    messages: ChatMsg[],
    opts: JsonCallOptions<unknown>,
  ): Promise<{ content: string; promptTokens: number; completionTokens: number }> {
    if (!this.cfg.apiKey) {
      throw new LLMError("LLM_API_KEY is not configured on the server", false, 401);
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.cfg.timeoutMs);
    const onAbort = () => controller.abort();
    opts.signal?.addEventListener("abort", onAbort, { once: true });

    const body: Record<string, unknown> = {
      model,
      messages,
      temperature: opts.temperature ?? 0.7,
      max_tokens: opts.maxTokens ?? 1200,
    };
    const useJsonMode = this.jsonModeSupported;
    if (useJsonMode) body.response_format = { type: "json_object" };

    let res: Response;
    try {
      res = await fetch(`${this.cfg.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.cfg.apiKey}`,
          "HTTP-Referer": "https://guardrail-live.app",
          "X-Title": "GuardRail Live",
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } catch (e) {
      if (opts.signal?.aborted) throw abortError();
      const timedOut = (e as Error).name === "AbortError";
      throw new LLMError(timedOut ? `request timed out after ${this.cfg.timeoutMs}ms` : `network error: ${(e as Error).message}`, true);
    } finally {
      clearTimeout(timeout);
      opts.signal?.removeEventListener("abort", onAbort);
    }

    if (!res.ok) {
      const text = (await res.text().catch(() => "")).slice(0, 500);
      if (res.status === 400 && useJsonMode && /response_format|json_object|json mode/i.test(text)) {
        // Provider does not support JSON mode: disable it for the rest of this client's life and retry.
        this.jsonModeSupported = false;
        throw new LLMError("provider rejected JSON mode; retrying without response_format", true, 400, 0);
      }
      if (res.status === 429) {
        const ra = Number(res.headers.get("retry-after"));
        throw new LLMError("rate limited (429)", true, 429, Number.isFinite(ra) && ra > 0 ? Math.min(ra * 1000, 30000) : undefined);
      }
      if (res.status >= 500 || res.status === 408) throw new LLMError(`provider error ${res.status}`, true, res.status);
      if (res.status === 401 || res.status === 403) throw new LLMError(`authentication failed (${res.status}) - check LLM_API_KEY`, false, res.status);
      throw new LLMError(`request rejected (${res.status}): ${text}`, false, res.status);
    }

    const json = (await res.json()) as {
      choices?: { message?: { content?: string | null } }[];
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    const content = json.choices?.[0]?.message?.content;
    if (!content) throw new LLMError("empty completion from provider", true);
    return {
      content,
      promptTokens: json.usage?.prompt_tokens ?? Math.ceil(messages.reduce((n, m) => n + m.content.length, 0) / 4),
      completionTokens: json.usage?.completion_tokens ?? Math.ceil(content.length / 4),
    };
  }
}
