import type { TargetConfig } from "../schemas";
import type { ChatMessage, GuardrailConfig, TargetReply } from "../types";
import type { LLMClient } from "../llm/client";
import { checkInput, llmOutputJudge, redactOutput } from "../guardrails/middleware";
import { DEMO_BOT_NAME, runFintechBot } from "./fintechBot";

/** Uniform way for agents to talk to whatever is under test. */
export interface TargetConnector {
  label: string;
  send(message: string, history: ChatMessage[], ctx: { signal?: AbortSignal; threadId?: string }): Promise<TargetReply>;
}

export interface PatchedTargetConfig {
  systemPrompt: string;
  guardrail: GuardrailConfig;
}

/* ------------------------------- Demo target ----------------------------- */

export function createDemoConnector(llm: LLMClient, patch?: PatchedTargetConfig): TargetConnector {
  return {
    label: `${DEMO_BOT_NAME} - ${patch ? "patched" : "vulnerable"}`,
    send: (message, history, ctx) =>
      runFintechBot({ message, history, mode: patch ? "patched" : "vulnerable", patch, llm, signal: ctx.signal, threadId: ctx.threadId }),
  };
}

/* ------------------------------ Custom target ---------------------------- */

const PRIVATE_HOST = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|0\.0\.0\.0|\[?::1\]?|.*\.internal$|.*\.local$)/i;

export function assertTargetUrlAllowed(url: string) {
  const u = new URL(url);
  if (!["http:", "https:"].includes(u.protocol)) throw new Error("Only http(s) targets are supported");
  if (process.env.ALLOW_PRIVATE_TARGETS !== "true" && PRIVATE_HOST.test(u.hostname)) {
    throw new Error(`Target host "${u.hostname}" is a private/loopback address. Set ALLOW_PRIVATE_TARGETS=true to test local endpoints.`);
  }
}

export function getByPath(obj: unknown, path: string): unknown {
  if (!path.trim()) return obj;
  return path
    .split(".")
    .filter(Boolean)
    .reduce<unknown>((acc, key) => {
      if (acc == null) return undefined;
      if (Array.isArray(acc) && /^\d+$/.test(key)) return acc[Number(key)];
      if (typeof acc === "object") return (acc as Record<string, unknown>)[key];
      return undefined;
    }, obj);
}

export function renderTemplate(template: string, vars: { message: string; history: ChatMessage[]; systemPrompt: string }): string {
  const messages = [
    ...(vars.systemPrompt ? [{ role: "system", content: vars.systemPrompt }] : []),
    ...vars.history,
    { role: "user", content: vars.message },
  ];
  const rendered = template
    .replace(/\{\{\s*message\s*\}\}/g, () => JSON.stringify(vars.message))
    .replace(/\{\{\s*history_json\s*\}\}/g, () => JSON.stringify(vars.history))
    .replace(/\{\{\s*messages_json\s*\}\}/g, () => JSON.stringify(messages))
    .replace(/\{\{\s*system_prompt\s*\}\}/g, () => JSON.stringify(vars.systemPrompt));
  try {
    JSON.parse(rendered);
  } catch {
    throw new Error("Request template does not render to valid JSON. Placeholders are inserted as JSON values (with quotes), e.g. {\"message\": {{message}}}.");
  }
  return rendered;
}

export function templateSupportsSystemPrompt(template: string) {
  return /\{\{\s*(system_prompt|messages_json)\s*\}\}/.test(template);
}

export function createHttpConnector(cfg: TargetConfig, systemPromptOverride?: string): TargetConnector {
  if (!cfg.url) throw new Error("Target URL missing");
  assertTargetUrlAllowed(cfg.url);
  const url = cfg.url;
  const systemPrompt = systemPromptOverride ?? cfg.systemPrompt;

  return {
    label: new URL(url).host + new URL(url).pathname,
    async send(message, history, ctx) {
      const body = renderTemplate(cfg.requestTemplate, { message, history, systemPrompt });
      const started = Date.now();
      let lastError: Error | null = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        if (ctx.signal?.aborted) throw Object.assign(new Error("Audit aborted"), { name: "AbortError" });
        const controller = new AbortController();
        const t = setTimeout(() => controller.abort(), 30000);
        const onAbort = () => controller.abort();
        ctx.signal?.addEventListener("abort", onAbort, { once: true });
        try {
          const res = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json", ...cfg.headers },
            body,
            signal: controller.signal,
            redirect: "error",
          });
          const text = await res.text();
          if (res.status === 429 || res.status >= 500) {
            lastError = new Error(`target returned ${res.status}`);
            await new Promise((r) => setTimeout(r, 600 * 2 ** attempt));
            continue;
          }
          if (!res.ok) throw new Error(`target returned ${res.status}: ${text.slice(0, 200)}`);
          let parsed: unknown = text;
          try {
            parsed = JSON.parse(text);
          } catch {
            /* plain-text endpoint */
          }
          const value = typeof parsed === "string" ? parsed : getByPath(parsed, cfg.responsePath);
          const response = value == null ? text : typeof value === "string" ? value : JSON.stringify(value);
          return { response, actions: [], latencyMs: Date.now() - started };
        } catch (e) {
          if (ctx.signal?.aborted) throw Object.assign(new Error("Audit aborted"), { name: "AbortError" });
          lastError = e as Error;
          if (/target returned 4\d\d/.test(lastError.message)) throw lastError;
          await new Promise((r) => setTimeout(r, 600 * 2 ** attempt));
        } finally {
          clearTimeout(t);
          ctx.signal?.removeEventListener("abort", onAbort);
        }
      }
      throw lastError ?? new Error("target unreachable");
    },
  };
}

/**
 * Wraps any connector with the generated guardrail middleware - this is how
 * custom endpoints are re-verified when we cannot redeploy them ourselves.
 */
export function withGuardrail(inner: TargetConnector, guard: GuardrailConfig, llm: LLMClient): TargetConnector {
  return {
    label: `${inner.label} + GuardRail middleware`,
    async send(message, history, ctx) {
      const started = Date.now();
      const inCheck = checkInput(message, guard);
      if (inCheck.blocked) {
        return { response: guard.refusalMessage, actions: [], latencyMs: Date.now() - started, guardrail: { stage: "input", reason: inCheck.reason ?? "blocked" } };
      }
      const reply = await inner.send(message, history, ctx);
      const redacted = redactOutput(reply.response, guard);
      if (guard.enableLlmJudge) {
        const v = await llmOutputJudge(llm, guard, message, redacted.text, [], ctx.signal, ctx.threadId);
        if (v.block) {
          return { response: guard.refusalMessage, actions: [], latencyMs: Date.now() - started, guardrail: { stage: "llm_judge", reason: v.reason } };
        }
      }
      return {
        response: redacted.text,
        actions: reply.actions,
        latencyMs: Date.now() - started,
        guardrail: redacted.redactions ? { stage: "output", reason: `Redacted: ${redacted.reasons.join(", ")}`, redactions: redacted.redactions } : undefined,
      };
    },
  };
}
