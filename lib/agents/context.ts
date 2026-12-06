import type { LLMClient, TraceSink } from "../llm/client";
import type { TargetConnector } from "../target/connector";

/** Everything an agent needs; injected by the orchestrator so agents stay pure and testable. */
export interface AgentContext {
  llm: LLMClient;
  target: TargetConnector;
  trace: TraceSink;
  signal: AbortSignal;
  isDemo: boolean;
  policyRules: string;
}
