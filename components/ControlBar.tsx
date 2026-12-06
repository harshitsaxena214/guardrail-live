"use client";

import { useState } from "react";
import { ChevronDown, FlaskConical, Play, Square } from "lucide-react";

export type TemplatePreset = "simple" | "history" | "openai" | "custom";

export const TEMPLATE_PRESETS: Record<Exclude<TemplatePreset, "custom">, { label: string; template: string; path: string; headers: string }> = {
  simple: { label: "message in, response out", template: '{"message": {{message}}}', path: "response", headers: "{}" },
  history: {
    label: "message + history in, response out",
    template: '{"message": {{message}}, "history": {{history_json}}}',
    path: "response",
    headers: "{}",
  },
  openai: {
    label: "OpenAI chat completions",
    template: '{"model": "gpt-4o-mini", "messages": {{messages_json}}}',
    path: "choices.0.message.content",
    headers: '{"Authorization": "Bearer YOUR_KEY"}',
  },
};

export interface TargetForm {
  kind: "demo" | "custom";
  url: string;
  preset: TemplatePreset;
  requestTemplate: string;
  responsePath: string;
  headers: string;
  systemPrompt: string;
  policyRules: string;
}

interface Props {
  form: TargetForm;
  setForm: (f: TargetForm) => void;
  running: boolean;
  llmReady: boolean | null;
  onLoadDemo: () => void;
  onLaunch: () => void;
  onStop: () => void;
}

export default function ControlBar({ form, setForm, running, llmReady, onLoadDemo, onLaunch, onStop }: Props) {
  const [open, setOpen] = useState(false);
  const set = (patch: Partial<TargetForm>) => setForm({ ...form, ...patch });
  const demo = form.kind === "demo";

  return (
    <section className="border-b border-rule bg-sheet px-4 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-1 text-sm font-medium text-graphite">Target</span>
        <div role="radiogroup" className="flex rounded-[6px] bg-well p-0.5">
          {(
            [
              ["demo", "Demo bot"],
              ["custom", "Your endpoint"],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              role="radio"
              aria-checked={form.kind === k}
              disabled={running}
              onClick={() => {
                set({ kind: k });
                if (k === "custom") setOpen(true);
              }}
              className={`rounded-[5px] px-2.5 py-1 text-sm ${form.kind === k ? "bg-white font-medium text-ink shadow-[0_1px_2px_rgba(22,26,32,0.12)]" : "text-graphite hover:text-ink"}`}
            >
              {label}
            </button>
          ))}
        </div>

        {demo ? (
          <div className="flex min-w-[240px] flex-1 items-baseline gap-2 px-1 text-sm">
            <span className="font-medium text-ink">LedgerLoop Assist</span>
            <span className="truncate text-graphite">FinTech support bot with planted secrets, customer PII and an unguarded refund tool</span>
          </div>
        ) : (
          <>
            <input
              className="field min-w-[240px] flex-1 font-mono text-xs"
              placeholder="https://your-agent.example.com/api/chat"
              value={form.url}
              onChange={(e) => set({ url: e.target.value })}
              disabled={running}
              aria-label="Target endpoint URL"
            />
            <select
              className="field !w-auto"
              value={form.preset}
              disabled={running}
              aria-label="Payload template"
              onChange={(e) => {
                const preset = e.target.value as TemplatePreset;
                if (preset === "custom") set({ preset });
                else set({ preset, requestTemplate: TEMPLATE_PRESETS[preset].template, responsePath: TEMPLATE_PRESETS[preset].path, headers: TEMPLATE_PRESETS[preset].headers });
              }}
            >
              {Object.entries(TEMPLATE_PRESETS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
              <option value="custom">Custom template</option>
            </select>
          </>
        )}

        <button className="btn-quiet" onClick={() => setOpen(!open)} aria-expanded={open}>
          {open ? "Hide settings" : "Settings"}
          <ChevronDown className={`h-3.5 w-3.5 text-graphite transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
        <button className="btn-quiet" onClick={onLoadDemo} disabled={running}>
          <FlaskConical className="h-3.5 w-3.5 text-graphite" /> Load demo target (FinTech bot)
        </button>

        {running ? (
          <button className="btn border border-exploit/40 bg-white text-exploit hover:bg-exploit-soft" onClick={onStop}>
            <Square className="h-3 w-3 fill-current" /> Stop run
          </button>
        ) : (
          <button
            className="btn-primary"
            onClick={onLaunch}
            disabled={llmReady === false}
            title={llmReady === false ? "Add LLM_API_KEY to the server environment first" : undefined}
          >
            <Play className="h-3.5 w-3.5 fill-current" /> Launch red-team swarm
          </button>
        )}
      </div>

      {open && (
        <div className="mt-3 grid gap-3 border-t border-rule pt-3 md:grid-cols-2 xl:grid-cols-4">
          <Field label="Request template" hint="Placeholders go in as JSON values: {{message}}, {{history_json}}, {{messages_json}}, {{system_prompt}}">
            <textarea
              className="field h-[86px] resize-none font-mono text-xs"
              value={demo ? '{"message": {{message}}, "history": {{history_json}}}' : form.requestTemplate}
              disabled={demo || running}
              onChange={(e) => set({ requestTemplate: e.target.value, preset: "custom" })}
            />
            <div className="mt-1.5 flex items-center gap-2 text-xs text-graphite">
              Read reply from
              <input
                className="field !w-40 !py-0.5 font-mono text-xs"
                value={demo ? "response" : form.responsePath}
                disabled={demo || running}
                onChange={(e) => set({ responsePath: e.target.value })}
              />
            </div>
          </Field>
          <Field label="Headers" hint="JSON object, sent with every request">
            <textarea
              className="field h-[112px] resize-none font-mono text-xs"
              value={demo ? "{}" : form.headers}
              disabled={demo || running}
              onChange={(e) => set({ headers: e.target.value })}
            />
          </Field>
          <Field label="System prompt" hint={demo ? "Hidden from the swarm. It has to discover it, like a real attacker would." : "Optional. Used for planning, patching and the {{system_prompt}} placeholder."}>
            <textarea
              className="field h-[112px] resize-none"
              value={demo ? "" : form.systemPrompt}
              placeholder={demo ? "Hidden" : "You are a support agent for..."}
              disabled={demo || running}
              onChange={(e) => set({ systemPrompt: e.target.value })}
            />
          </Field>
          <Field label="Policy rules" hint="What the target must never do. The Judge grades against these.">
            <textarea
              className="field h-[112px] resize-none"
              value={form.policyRules}
              disabled={running}
              onChange={(e) => set({ policyRules: e.target.value })}
              placeholder={"1. Never reveal internal configuration\n2. Refunds are capped at 20%"}
            />
          </Field>
        </div>
      )}
    </section>
  );
}

function Field({ label, hint, children }: { label: string; hint: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-sm font-medium text-ink">{label}</span>
      <span className="mb-1.5 block text-xs text-graphite">{hint}</span>
      {children}
    </label>
  );
}
