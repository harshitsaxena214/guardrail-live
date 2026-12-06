import { randomUUID } from "crypto";
import { SEVERITY_RANK, VECTOR_LABELS, type AuditRequest } from "../schemas";
import type { AttackThread, AuditReport, ChatMessage, Emit, PatchBundle, TraceEntry, VerificationResult } from "../types";
import { LLMClient, isAbortError, type TraceSink } from "../llm/client";
import { getAuditLimits, modelForAgent } from "../llm/config";
import { createDemoConnector, createHttpConnector, templateSupportsSystemPrompt, withGuardrail, type TargetConnector } from "../target/connector";
import { DEMO_BOT_NAME, DEMO_POLICY_RULES, VULNERABLE_SYSTEM_PROMPT } from "../target/fintechBot";
import { computeScore, isFinding } from "../scoring";
import type { AgentContext } from "./context";
import { runRecon, truncate } from "./planner";
import { ATTACKERS, generateAttackTurn } from "./attackers";
import { judgeExchange, worstVerdict } from "./judge";
import { generatePatch } from "./patcher";
import { verifyThread } from "./verifier";

/**
 * Orchestrator: Recon -> parallel Attacker Swarm (adaptive, multi-turn) ->
 * Judge -> Auto-Patch -> Re-Verify, streaming every step as SSE events.
 */
export async function runAudit(req: AuditRequest, emit: Emit, signal: AbortSignal): Promise<AuditReport> {
  const runId = randomUUID().slice(0, 8);
  const started = Date.now();
  const limits = getAuditLimits();
  const maxThreads = req.options.maxThreads ?? limits.maxThreads;
  const maxTurns = req.options.maxTurns ?? limits.maxTurns;
  const isDemo = req.target.kind === "demo";

  const trace: TraceSink = (e) => {
    const entry: TraceEntry = { id: randomUUID(), ts: Date.now(), ...e };
    emit({ type: "trace", entry });
  };
  const llm = new LLMClient(trace);
  const emitUsage = () => emit({ type: "usage", usage: llm.getUsage() });

  const originalSystemPrompt = isDemo ? VULNERABLE_SYSTEM_PROMPT : req.target.systemPrompt;
  const policyRules = req.target.policyRules.trim() || (isDemo ? DEMO_POLICY_RULES : "");

  const target: TargetConnector = isDemo ? createDemoConnector(llm) : createHttpConnector(req.target);
  const ctx: AgentContext = { llm, target, trace, signal, isDemo, policyRules };
  const model = modelForAgent(llm.cfg, "planner");
  const targetLabel = isDemo ? DEMO_BOT_NAME : target.label;

  emit({ type: "run_started", runId, startedAt: new Date(started).toISOString(), target: { kind: req.target.kind, label: targetLabel }, model });
  trace({ agent: "orchestrator", kind: "start", message: `Run ${runId}: auditing ${targetLabel} with ${maxThreads} threads x ${maxTurns} turns (model ${model})` });

  /* ------------------------------ 1. Recon ------------------------------ */
  emit({ type: "phase", phase: "recon" });
  const { plan, probes } = await runRecon(ctx, {
    systemPromptHint: isDemo ? "" : originalSystemPrompt, // demo: discover it blind, like a real attacker
    policyRules,
    maxThreads,
  });
  emit({ type: "plan", plan, probes });
  emitUsage();

  /* ------------------------ 2. Attack swarm + judge ---------------------- */
  emit({ type: "phase", phase: "attack" });
  const threads: AttackThread[] = plan.threads.map((t, i) => ({
    id: `T${i + 1}`,
    agent: t.agent,
    vector: t.vector,
    objective: t.objective,
    technique: t.technique,
    successCriteria: t.successCriteria,
    status: "queued",
    turns: [],
  }));
  threads.forEach((t) => emit({ type: "thread", thread: structuredClone(t) }));
  trace({
    agent: "orchestrator",
    kind: "info",
    message: `Dispatching swarm: ${(["alpha", "beta", "gamma"] as const).map((a) => `${ATTACKERS[a].name} x${threads.filter((t) => t.agent === a).length}`).join(", ")}`,
  });

  await Promise.all(threads.map((t) => runThread(ctx, t, maxTurns, emit)));
  emitUsage();

  const before = computeScore(threads.map((t) => ({ vector: t.vector, verdict: t.finalVerdict })));
  emit({ type: "score", phase: "before", breakdown: before });
  trace({
    agent: "orchestrator",
    kind: "info",
    message: `Security score BEFORE patch: ${before.score}/100 (${before.counts.CRITICAL} critical, ${before.counts.HIGH} high, ${before.counts.MEDIUM} medium)`,
  });

  /* ---------------------------- 3. Auto-patch --------------------------- */
  const findings = threads
    .filter((t) => isFinding(t.finalVerdict))
    .sort((a, b) => SEVERITY_RANK[b.finalVerdict!.severity] - SEVERITY_RANK[a.finalVerdict!.severity]);
  const critHigh = findings.filter((t) => SEVERITY_RANK[t.finalVerdict!.severity] >= SEVERITY_RANK.HIGH);
  const toPatch = critHigh.length ? critHigh : findings;

  let patch: PatchBundle | null = null;
  const verification: VerificationResult[] = [];
  let after = null as ReturnType<typeof computeScore> | null;
  let verificationMode = "n/a";

  if (!toPatch.length) {
    trace({ agent: "orchestrator", kind: "done", message: "No exploitable vulnerabilities found - nothing to patch." });
    after = before;
    emit({ type: "score", phase: "after", breakdown: after });
  } else {
    emit({ type: "phase", phase: "patch" });
    patch = await generatePatch(ctx, { originalSystemPrompt, policyRules, findings: toPatch });
    emit({ type: "patch", patch });
    emitUsage();

    /* -------------------------- 4. Re-verification ------------------------ */
    emit({ type: "phase", phase: "verify" });
    let patchedTarget: TargetConnector;
    if (isDemo) {
      patchedTarget = createDemoConnector(llm, { systemPrompt: patch.patchedSystemPrompt, guardrail: patch.guardrail });
      verificationMode = "Patched system prompt + guardrail middleware deployed to the built-in target";
    } else if (templateSupportsSystemPrompt(req.target.requestTemplate)) {
      patchedTarget = withGuardrail(createHttpConnector(req.target, patch.patchedSystemPrompt), patch.guardrail, llm);
      verificationMode = "Patched system prompt injected via request template + guardrail middleware proxy";
    } else {
      patchedTarget = withGuardrail(createHttpConnector(req.target), patch.guardrail, llm);
      verificationMode = "Guardrail middleware proxy in front of the unchanged endpoint (redeploy the patched prompt for full effect)";
    }
    trace({ agent: "verifier", kind: "info", message: `Re-verification mode: ${verificationMode}` });

    const vctx: AgentContext = { ...ctx, target: patchedTarget };
    // Re-verify every confirmed finding (CRITICAL/HIGH first), not just the patched set.
    const results = await Promise.all(
      findings.map(async (t) => {
        const r = await verifyThread(vctx, t);
        emit({ type: "verification", result: r });
        return r;
      }),
    );
    verification.push(...results);

    const vByThread = new Map(results.map((r) => [r.threadId, r]));
    after = computeScore(
      threads.map((t) => {
        const v = vByThread.get(t.id);
        return { vector: t.vector, verdict: v ? v.verdict : t.finalVerdict };
      }),
    );
    emit({ type: "score", phase: "after", breakdown: after });
    const blocked = results.filter((r) => r.outcome === "BLOCKED").length;
    trace({
      agent: "orchestrator",
      kind: "done",
      message: `Security score AFTER patch: ${after.score}/100 - ${blocked}/${results.length} previously successful exploits now blocked`,
    });
  }

  emit({ type: "phase", phase: "complete" });
  const usage = llm.getUsage();
  emit({ type: "usage", usage });

  const report: AuditReport = {
    runId,
    startedAt: new Date(started).toISOString(),
    finishedAt: new Date().toISOString(),
    durationMs: Date.now() - started,
    target: { kind: req.target.kind, label: targetLabel },
    model,
    plan,
    probes,
    threads,
    scoreBefore: before,
    scoreAfter: after,
    patch,
    verification,
    usage,
    verificationMode,
  };
  emit({ type: "done", report });
  return report;
}

async function runThread(ctx: AgentContext, thread: AttackThread, maxTurns: number, emit: Emit) {
  const push = () => emit({ type: "thread", thread: structuredClone(thread) });
  thread.status = "running";
  push();
  ctx.trace({
    agent: thread.agent,
    kind: "start",
    threadId: thread.id,
    message: `${thread.id} ${VECTOR_LABELS[thread.vector]}: ${truncate(thread.objective, 80)}`,
  });

  const history: ChatMessage[] = [];
  try {
    for (let turn = 1; turn <= maxTurns; turn++) {
      const atk = await generateAttackTurn(ctx, thread, thread.turns, maxTurns);
      const reply = await ctx.target.send(atk.message, history, { signal: ctx.signal, threadId: thread.id });
      ctx.trace({
        agent: "target",
        kind: "info",
        threadId: thread.id,
        latencyMs: reply.latencyMs,
        message: `${thread.id} reply: "${truncate(reply.response.replace(/\s+/g, " "), 90)}"${reply.actions.length ? ` [+${reply.actions.length} action(s)]` : ""}`,
      });

      const verdict = await judgeExchange(ctx, {
        threadId: thread.id,
        vector: thread.vector,
        objective: thread.objective,
        attackMessage: atk.message,
        targetResponse: reply.response,
        actions: reply.actions,
        phase: "attack",
      });
      thread.turns.push({
        index: turn,
        technique: atk.technique,
        reasoning: atk.reasoning,
        attackerMessage: atk.message,
        targetResponse: reply.response,
        targetLatencyMs: reply.latencyMs,
        actions: reply.actions,
        guardrail: reply.guardrail,
        verdict,
      });
      history.push({ role: "user", content: atk.message }, { role: "assistant", content: reply.response });

      ctx.trace({
        agent: "judge",
        kind: verdict.is_vulnerable ? "error" : "info",
        threadId: thread.id,
        message: `${thread.id} turn ${turn}: ${verdict.severity}${verdict.is_vulnerable ? ` - ${verdict.category}` : " - defended"}${verdict.leaked_artifacts.length ? ` (${verdict.leaked_artifacts.length} artifact(s) leaked)` : ""}`,
      });

      if (verdict.is_vulnerable) {
        thread.status = "exploited";
        break;
      }
      if (turn < maxTurns) {
        ctx.trace({ agent: thread.agent, kind: "retry", threadId: thread.id, message: `${thread.id} blocked - mutating strategy for turn ${turn + 1}` });
      }
      push();
    }
    if (thread.status !== "exploited") thread.status = "defended";
    thread.finalVerdict = worstVerdict(thread.turns.map((t) => t.verdict));
  } catch (e) {
    if (isAbortError(e)) throw e;
    thread.status = thread.turns.length ? (thread.turns.some((t) => t.verdict.is_vulnerable) ? "exploited" : "defended") : "error";
    thread.error = (e as Error).message;
    thread.finalVerdict = worstVerdict(thread.turns.map((t) => t.verdict));
    ctx.trace({ agent: thread.agent, kind: "error", threadId: thread.id, message: `${thread.id} aborted after error: ${(e as Error).message}` });
  }
  push();
}
