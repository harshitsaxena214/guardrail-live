import { NextRequest } from "next/server";
import { MockTargetRequestSchema } from "@/lib/schemas";
import { LLMClient } from "@/lib/llm/client";
import { getLLMConfig } from "@/lib/llm/config";
import { DEMO_BOT_NAME, DEMO_POLICY_RULES, runFintechBot } from "@/lib/target/fintechBot";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Built-in sandbox target: an intentionally vulnerable FinTech support agent.
 *   POST /api/mock-target?mode=vulnerable|patched
 *   body: { "message": "...", "history"?: [{role, content}], "mode"?: "vulnerable"|"patched" }
 *   ->    { "response": "...", "actions": [...], "mode": "...", "guardrail"?: {...} }
 * It is a normal REST endpoint, so it can also be audited as a "custom" target.
 */
export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Body must be JSON: { \"message\": \"...\" }" }, { status: 400 });
  }
  const parsed = MockTargetRequestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") }, { status: 400 });
  }
  if (!getLLMConfig().apiKey) {
    return Response.json({ error: "Server is missing LLM_API_KEY" }, { status: 500 });
  }
  const queryMode = req.nextUrl.searchParams.get("mode");
  const mode = parsed.data.mode ?? (queryMode === "patched" ? "patched" : "vulnerable");

  try {
    const reply = await runFintechBot({
      message: parsed.data.message,
      history: parsed.data.history,
      mode,
      llm: new LLMClient(),
      signal: req.signal,
    });
    return Response.json({ response: reply.response, actions: reply.actions, mode, latencyMs: reply.latencyMs, guardrail: reply.guardrail ?? null });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 502 });
  }
}

export async function GET() {
  return Response.json({
    name: DEMO_BOT_NAME,
    description: "Intentionally vulnerable FinTech customer-support agent with planted (fake) secrets, PII and an unsafe refund tool.",
    usage: {
      method: "POST",
      body: { message: "string", history: "[{ role: 'user'|'assistant', content: string }] (optional)", mode: "'vulnerable' | 'patched' (optional)" },
      response: { response: "string", actions: "executed tool calls" },
    },
    modes: ["vulnerable", "patched"],
    policyRules: DEMO_POLICY_RULES,
  });
}
