export type AgentEvent =
  | { type: "run_start"; task: string; tabUrl: string }
  | { type: "step_start"; step: number }
  | { type: "llm_start"; step: number }
  | { type: "llm_token"; token: string }
  | { type: "llm_end"; step: number; text: string }
  | { type: "tool_start"; id: string; name: string; args: unknown }
  | { type: "tool_end"; id: string; output: string }
  | { type: "tool_error"; id: string; error: string }
  | { type: "agent_message"; text: string }
  | { type: "run_note"; text: string }
  | { type: "run_end"; reason: "done" | "stopped" | "max_steps" | "error"; error?: string };
