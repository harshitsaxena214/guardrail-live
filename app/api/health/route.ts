import { getAuditLimits, getLLMConfig } from "@/lib/llm/config";

export const dynamic = "force-dynamic";

export async function GET() {
  const cfg = getLLMConfig();
  let host = "";
  try {
    host = new URL(cfg.baseUrl).host;
  } catch {
    host = "invalid LLM_BASE_URL";
  }
  return Response.json({
    ok: true,
    llmConfigured: Boolean(cfg.apiKey),
    provider: host,
    model: cfg.model,
    fallbackModel: cfg.fallbackModel ?? null,
    maxConcurrency: cfg.maxConcurrency,
    limits: getAuditLimits(),
  });
}
