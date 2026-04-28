import { env } from "@/config/env";
import { apiRequest } from "@/shared/api";

export type AgentToolCall = {
  id: string;
  name: string;
  args: Record<string, unknown>;
};

export type AgentAssistantTurn = {
  role: "assistant";
  content: string;
  tool_call: AgentToolCall | null;
};

export type AgentToolResultTurn = {
  role: "tool_result";
  tool_call_id: string;
  tool_name: string;
  content: string;
  is_error: boolean;
};

export type AgentRunResponse = {
  session_id: string;
  assistant: AgentAssistantTurn;
  done: boolean;
  step: number;
};

type AgentStreamEvent =
  | { type: "token"; token: string; result?: undefined; error?: undefined }
  | { type: "result"; token?: undefined; result: AgentRunResponse; error?: undefined }
  | { type: "error"; token?: undefined; result?: undefined; error: string };

export async function startAgentRun(
  task: string,
  accessToken: string,
): Promise<AgentRunResponse> {
  return apiRequest<AgentRunResponse>("/agent/runs", {
    method: "POST",
    token: accessToken,
    body: { task },
  });
}

export async function streamStartAgentRun(
  task: string,
  accessToken: string,
  onToken: (token: string) => void,
  signal?: AbortSignal,
): Promise<AgentRunResponse> {
  return streamAgentResponse("/agent/runs/stream", accessToken, { task }, onToken, signal);
}

export async function continueAgentRun(
  sessionId: string,
  accessToken: string,
  toolResult?: AgentToolResultTurn,
): Promise<AgentRunResponse> {
  return apiRequest<AgentRunResponse>(`/agent/runs/${sessionId}/continue`, {
    method: "POST",
    token: accessToken,
    body: toolResult ? { tool_result: toolResult } : {},
  });
}

export async function streamContinueAgentRun(
  sessionId: string,
  accessToken: string,
  onToken: (token: string) => void,
  toolResult?: AgentToolResultTurn,
  signal?: AbortSignal,
): Promise<AgentRunResponse> {
  return streamAgentResponse(
    `/agent/runs/${sessionId}/continue/stream`,
    accessToken,
    toolResult ? { tool_result: toolResult } : {},
    onToken,
    signal,
  );
}

async function streamAgentResponse(
  path: string,
  accessToken: string,
  body: unknown,
  onToken: (token: string) => void,
  signal?: AbortSignal,
): Promise<AgentRunResponse> {
  const response = await fetch(`${env.backendUrl}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(body),
    signal,
  });

  if (!response.ok || !response.body) {
    throw new Error("Streaming request failed.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    if (signal?.aborted) {
      throw new Error("Agent run stopped.");
    }

    const { value, done } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });

    let newlineIndex = buffer.indexOf("\n");
    while (newlineIndex !== -1) {
      const rawLine = buffer.slice(0, newlineIndex).trim();
      buffer = buffer.slice(newlineIndex + 1);

      if (rawLine) {
        const event = JSON.parse(rawLine) as AgentStreamEvent;
        if (event.type === "token") {
          onToken(event.token);
        } else if (event.type === "result") {
          return event.result;
        } else if (event.type === "error") {
          throw new Error(event.error);
        }
      }

      newlineIndex = buffer.indexOf("\n");
    }

    if (done) {
      break;
    }
  }

  throw new Error("Streaming response ended without a final result.");
}
