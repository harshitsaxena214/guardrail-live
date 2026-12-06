import { NextRequest } from "next/server";
import { AuditRequestSchema } from "@/lib/schemas";
import { runAudit } from "@/lib/agents/orchestrator";
import { getLLMConfig } from "@/lib/llm/config";
import type { AuditEvent } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * POST /api/audit  ->  text/event-stream
 * Streams every agent step of a red-team run as Server-Sent Events.
 */
export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Body must be JSON" }, { status: 400 });
  }
  const parsed = AuditRequestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") },
      { status: 400 },
    );
  }
  if (!getLLMConfig().apiKey) {
    return Response.json(
      { error: "Server is missing LLM_API_KEY. Add it to .env.local (see .env.example) and restart." },
      { status: 500 },
    );
  }

  const encoder = new TextEncoder();
  const abort = new AbortController();
  req.signal.addEventListener("abort", () => abort.abort(), { once: true });

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      const write = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          closed = true;
        }
      };
      const emit = (event: AuditEvent) => write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
      const heartbeat = setInterval(() => write(`: keep-alive ${Date.now()}\n\n`), 10000);
      write(`retry: 100000\n\n`);

      runAudit(parsed.data, emit, abort.signal)
        .catch((e: Error) => {
          if (e.name === "AbortError") return;
          console.error("[audit] fatal", e);
          emit({ type: "error", message: e.message || "Audit failed", fatal: true });
        })
        .finally(() => {
          clearInterval(heartbeat);
          closed = true;
          try {
            controller.close();
          } catch {
            /* already closed */
          }
        });
    },
    cancel() {
      abort.abort();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
