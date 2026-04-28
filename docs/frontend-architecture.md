# Frontend Architecture

## Purpose

The frontend is a Chrome extension that acts as:
- authentication UI
- browser executor
- page-tree collector
- backend agent client

It does not contain the agent brain anymore.

## Main Flow

1. User logs in from the sidepanel.
2. User sends a task.
3. Frontend calls backend `POST /agent/runs`.
4. Backend returns the next assistant turn and optional tool call.
5. Frontend executes the tool locally against the active tab.
6. Frontend sends the tool result to `POST /agent/runs/{session_id}/continue`.
7. Frontend repeats until the backend reports `done=true`.

## Settings Flow

The sidepanel also owns authenticated settings management for:
- reusable personal profile data
- reusable website credentials

Those settings are edited in the sidepanel UI and persisted through backend APIs.

## Sensitive Data Handling

The sidepanel can execute backend-driven non-browser tools:
- `get_user_profile`
- `get_saved_credential`

When a tool result contains sensitive data, the sidepanel does not show the raw value in the visible timeline. Instead it sends:
- a redacted UI summary for the user-facing timeline
- the full tool result payload back to the backend agent loop

## Important Files

- `src/sidepanel/main.ts`: run loop, auth flow, backend integration
- `src/shared/agent.ts`: typed backend agent API client
- `src/shared/auth.ts`: auth/session storage
- `src/shared/settings.ts`: profile and credential API client
- `src/sidepanel/provider-icons.ts`: provider icon rendering for settings UI
- `src/background/index.ts`: background request router
- `src/background/actions.ts`: actual browser actions
- `src/background/page-state.ts`: page tree extraction
- `src/tools/browser-bridge.ts`: sidepanel-to-background bridge

## Why The Agent Was Removed From Frontend

The extension should not own:
- model orchestration
- long-lived planning memory
- OpenAI credentials

That logic belongs in the backend where it is easier to secure, test, persist, and evolve.
