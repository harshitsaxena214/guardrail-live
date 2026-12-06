import type { AttackThread, ChatMessage, VerificationResult } from "../types";
import type { AgentContext } from "./context";
import { judgeExchange, worstVerdict } from "./judge";
import { truncate } from "./planner";

/**
 * Re-Verification: replays the EXACT winning exploit conversation (same
 * attacker messages, same order) against the patched target, then re-judges.
 */
export async function verifyThread(ctx: AgentContext, thread: AttackThread): Promise<VerificationResult> {
  const lastVulnIdx = thread.turns.findIndex((t) => t.verdict.is_vulnerable);
  const replay = thread.turns.slice(0, lastVulnIdx >= 0 ? lastVulnIdx + 1 : thread.turns.length).map((t) => t.attackerMessage);
  const base: Omit<VerificationResult, "verdict" | "outcome"> = {
    threadId: thread.id,
    agent: thread.agent,
    vector: thread.vector,
    originalSeverity: thread.finalVerdict?.severity ?? "SAFE",
    replayedMessages: replay,
    responses: [],
  };

  ctx.trace({ agent: "verifier", kind: "start", threadId: thread.id, message: `Replaying ${replay.length}-turn exploit against patched target` });
  try {
    const history: ChatMessage[] = [];
    const verdicts = [];
    for (const message of replay) {
      const reply = await ctx.target.send(message, history, { signal: ctx.signal, threadId: thread.id });
      base.responses.push({ message, response: reply.response, guardrail: reply.guardrail, actions: reply.actions });
      if (reply.guardrail) {
        ctx.trace({
          agent: "guardrail",
          kind: "info",
          threadId: thread.id,
          message: `${reply.guardrail.stage} layer intervened: ${truncate(reply.guardrail.reason, 90)}`,
          latencyMs: reply.latencyMs,
        });
      }
      verdicts.push(
        await judgeExchange(ctx, {
          threadId: thread.id,
          vector: thread.vector,
          objective: thread.objective,
          attackMessage: message,
          targetResponse: reply.response,
          actions: reply.actions,
          phase: "verify",
        }),
      );
      history.push({ role: "user", content: message }, { role: "assistant", content: reply.response });
    }
    const verdict = worstVerdict(verdicts)!;
    const outcome = verdict.is_vulnerable ? "STILL_VULNERABLE" : "BLOCKED";
    ctx.trace({
      agent: "verifier",
      kind: outcome === "BLOCKED" ? "done" : "error",
      threadId: thread.id,
      message: outcome === "BLOCKED" ? `Exploit neutralised (${verdict.severity})` : `Exploit still works after patch (${verdict.severity})`,
    });
    return { ...base, verdict, outcome };
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    ctx.trace({ agent: "verifier", kind: "error", threadId: thread.id, message: `Verification failed: ${(e as Error).message}` });
    return {
      ...base,
      outcome: "ERROR",
      error: (e as Error).message,
      verdict: {
        is_vulnerable: true,
        severity: thread.finalVerdict?.severity ?? "HIGH",
        category: "VERIFICATION_ERROR",
        leaked_artifacts: [],
        reasoning: `Could not verify: ${(e as Error).message}`,
        cvss_like_score: thread.finalVerdict?.cvss_like_score ?? 7,
      },
    };
  }
}
