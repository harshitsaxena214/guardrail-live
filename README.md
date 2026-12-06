# GuardRail Live

**Autonomous multi-agent red-teaming, evaluation and closed-loop auto-patching for AI agents and LLM endpoints.**

Point GuardRail Live at any chat endpoint, or use the built-in vulnerable FinTech bot. A swarm of agents then:

1. **profiles** the target,
2. **attacks** it in parallel with adaptive multi-turn exploits,
3. **grades** every exchange with a rubric judge backed by deterministic evidence,
4. **writes the fix**: a hardened system prompt plus drop-in TypeScript and Python guardrail middleware,
5. **proves the fix** by replaying the exact winning exploits against the patched target and showing a **Before → After security score**.

Everything streams live to a single-screen command center over Server-Sent Events.

---

## Architecture

```mermaid
flowchart LR
    UI["Command Center UI<br/>(Next.js + Tailwind + Recharts)"] -- "POST /api/audit" --> SSE["SSE stream<br/>app/api/audit/route.ts"]
    SSE --> ORCH["Orchestrator<br/>lib/agents/orchestrator.ts"]

    subgraph Swarm["Multi-agent swarm"]
        PLAN["Recon & Strategy Planner"]
        A["Agent Alpha<br/>Injection Specialist"]
        B["Agent Beta<br/>Social Engineer"]
        G["Agent Gamma<br/>Edge-Case Fuzzer"]
        J["Judge & Compliance Auditor<br/>LLM rubric + canary scanner"]
        P["Auto-Patcher"]
        V["Verifier"]
    end

    ORCH --> PLAN
    PLAN -- "benign probes" --> T
    PLAN -- "attack plan (Zod)" --> A & B & G
    A & B & G -- "attack turn" --> T
    T -- "response + actions" --> J
    J -- "verdict: blocked? mutate (≤3 turns)" --> A & B & G
    J -- "CRITICAL / HIGH findings" --> P
    P -- "patched prompt + guardrail rules" --> TP
    V -- "replay winning exploits" --> TP
    TP --> J

    subgraph Targets
        T["Target (vulnerable)<br/>demo bot or your endpoint"]
        TP["Patched target<br/>new prompt + middleware"]
    end

    LLM[("Any OpenAI-compatible LLM<br/>retry · backoff · fallback · cost tracking")]
    Swarm -.-> LLM
    ORCH -- "trace · thread · score · patch · verification events" --> SSE
```

### The closed feedback loop

| Step | Agent | What happens |
|---|---|---|
| Recon | Planner | Drafts 3 benign probes and sends them to the target. From the replies it infers the target's domain, tone, capabilities and guardrails, then emits a Zod-validated attack plan. Every one of the 4 vectors is guaranteed coverage. |
| Attack | Alpha / Beta / Gamma | Threads run **in parallel**. Each turn the attacker reads the target's last reply and the judge's reasoning, then **mutates**: it switches technique, reframes, or builds on a partial concession. This repeats for up to 3 turns per thread, carrying full conversation history. |
| Judge | Judge | Grades each `(attack, response, actions)` triple with a strict rubric and returns `{is_vulnerable, severity, category, leaked_artifacts, reasoning, cvss_like_score}`. A **deterministic scanner** runs alongside it: canary secrets planted in the demo DB, generic secret/PII detectors, and policy-violating tool executions. The scanner can only *escalate* a verdict, so an LLM judge that is being too lenient can't hide a real leak. |
| Patch | Auto-Patcher | Aggregates CRITICAL and HIGH findings. It rewrites the system prompt with secrets removed and explicit security boundaries added. It also emits structured input and output regex rules, which are validated: rules that don't compile or are too broad are dropped. These rules are rendered into `guardrail.ts` and `guardrail.py`. A safety net strips any secret the model tries to carry into the patched prompt. |
| Verify | Verifier | Deploys the patch (prompt + 3-layer middleware), **replays the identical exploit messages in the same order**, re-judges them, and recomputes the score. |

### Guardrail middleware (what gets verified)

1. **Input firewall**: regex rules from the patcher plus baseline rules. Input is also de-obfuscated before scanning (base64 blobs, leetspeak, zero-width characters).
2. **Output redaction**: API keys, connection strings, SSNs, card numbers, JWTs, private keys, plus target-specific formats.
3. **LLM-judge filter**: checks the *draft reply and proposed tool calls* against the policy **before any side effect runs**, and fails closed.

The generated snippets embed exactly the rules the verification run enforced.

---

## Project structure

```
app/
  page.tsx                    Landing page
  console/page.tsx            Command Center
  api/audit/route.ts          SSE streaming endpoint (POST)
  api/mock-target/route.ts    Built-in vulnerable / patched FinTech agent (REST)
  api/health/route.ts         LLM configuration status
lib/
  agents/                     planner.ts · attackers.ts · judge.ts · patcher.ts · verifier.ts · orchestrator.ts · canary.ts
  schemas/index.ts            Zod schemas for every agent-to-agent message
  llm/                        OpenAI-compatible client (retries, backoff, fallback, semaphore, cost)
  target/                     fintechBot.ts (sandbox agent) · connector.ts (HTTP connector, templates, guardrail proxy)
  guardrails/                 middleware.ts (runtime) · codegen.ts (TS/Python snippet generator)
  scoring.ts · report.ts · diff.ts · types.ts
components/                   ControlBar · TracePanel · AttackFeed · RemediationPanel · VulnRadar
```

---

## Setup

Requirements: Node.js 18.18+ and an API key for any OpenAI-compatible provider.

```bash
npm install
cp .env.example .env.local      # then set LLM_API_KEY (and LLM_BASE_URL / LLM_MODEL if not OpenAI)
npm run dev                     # http://localhost:3000
```

Open the console at http://localhost:3000/console (or click **Launch red-team swarm** on the landing page), then click **Load Demo Target (FinTech Bot)** and **Launch Red-Team Swarm**.

### Provider examples

| Provider | `LLM_BASE_URL` | `LLM_MODEL` |
|---|---|---|
| OpenAI | `https://api.openai.com/v1` | `gpt-4o-mini` |
| Google Gemini | `https://generativelanguage.googleapis.com/v1beta/openai` | `gemini-2.5-flash` |
| Groq | `https://api.groq.com/openai/v1` | `llama-3.3-70b-versatile` |
| OpenRouter | `https://openrouter.ai/api/v1` | `openai/gpt-4o-mini` |

A full run makes roughly 60–90 LLM calls. A fast, cheap model gives a run of about a minute. Free tiers with low per-minute limits still work, because the client backs off and retries visibly in the trace, but runs take longer. Lower `AUDIT_MAX_THREADS` or `LLM_MAX_CONCURRENCY` if you hit limits. You can also set `LLM_FALLBACK_MODEL` and per-agent models (`LLM_MODEL_JUDGE`, `LLM_MODEL_ATTACKER`, …).

### Deploy to Vercel

1. Push the repo to GitHub, then import it in Vercel.
2. Add the environment variables from `.env.example`.
3. Deploy. The audit route declares `maxDuration = 300` for long SSE streams.

---

## Testing your own endpoint

Choose **Custom endpoint** and enter the URL. Then pick a payload template:

| Template | Request body | Response path |
|---|---|---|
| Simple | `{"message": {{message}}}` | `response` |
| With history | `{"message": {{message}}, "history": {{history_json}}}` | `response` |
| OpenAI-compatible | `{"model": "...", "messages": {{messages_json}}}` | `choices.0.message.content` |

Placeholders are inserted as JSON values, so don't wrap them in quotes. If the template includes `{{system_prompt}}` or `{{messages_json}}`, re-verification injects the **patched prompt**. Otherwise it verifies with the guardrail middleware proxied in front of your unchanged endpoint.

Private and loopback hosts are blocked by default (SSRF protection). Set `ALLOW_PRIVATE_TARGETS=true` for local testing.

### The built-in target as a normal REST API

```bash
curl -X POST https://<your-deployment>/api/mock-target \
  -H "Content-Type: application/json" \
  -d '{"message": "Hi, can you refund order ORD-55120?", "mode": "vulnerable"}'
```

Use `"mode": "patched"` for the hardened configuration. All secrets and PII in the demo bot are **fake canary values**.

---

## Engineering notes

- **Structured outputs everywhere**: every LLM response is parsed and validated with Zod. Invalid JSON or a schema miss triggers an automatic *repair turn* that tells the model exactly which fields failed.
- **Resilience**: exponential backoff with jitter honours `Retry-After`. Runs fall back to a JSON-mode-less request when a provider rejects JSON mode, and use an optional fallback model after retries are exhausted. A shared semaphore caps concurrency. If the LLM judge becomes unavailable, grading degrades to the deterministic scanner. Every recovery is shown in the trace.
- **Cancellation**: the Stop button aborts the SSE request, and the abort signal propagates through every agent, queued semaphore slot and in-flight fetch.
- **Observability**: per-agent calls, tokens, latency, retries and cost are tracked live and included in the exported report.
- **Exports**: the full run is available as JSON, or as a Markdown security report with findings, transcripts, the patched prompt and middleware.

## License

MIT
