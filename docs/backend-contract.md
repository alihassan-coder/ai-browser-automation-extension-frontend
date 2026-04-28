# Frontend to Backend Contract

## Auth

The frontend stores the backend JWT in `chrome.storage.local`.

All agent API calls send:

```http
Authorization: Bearer <token>
```

## Agent Endpoints

### Start a run

`POST /agent/runs`

Request:

```json
{
  "task": "Open the pricing page and summarize the plans."
}
```

Response data:

```json
{
  "session_id": "uuid-string",
  "assistant": {
    "role": "assistant",
    "content": "I will inspect the page first.",
    "tool_call": {
      "id": "tool-call-id",
      "name": "read_page",
      "args": {}
    }
  },
  "done": false,
  "step": 1
}
```

### Continue a run

`POST /agent/runs/{session_id}/continue`

Request:

```json
{
  "tool_result": {
    "role": "tool_result",
    "tool_call_id": "tool-call-id",
    "tool_name": "read_page",
    "content": "{...serialized page tree...}",
    "is_error": false
  }
}
```

## Tool Execution Rule

The backend chooses the next tool.
The frontend executes it locally in Chrome.

This split is required because only the extension can:
- inspect the live active tab
- use the Chrome debugger APIs
- dispatch browser input events

## Settings Endpoints Used By Frontend

### Profile

- `GET /settings/profile`
- `PUT /settings/profile`

### Stored Website Credentials

- `GET /settings/credentials/providers`
- `GET /settings/credentials`
- `POST /settings/credentials`
- `PUT /settings/credentials/{credential_id}`
- `DELETE /settings/credentials/{credential_id}`
- `POST /settings/credentials/resolve-current-site`

## Sensitive Tool Result Handling

For normal browser tools, the frontend sends the same output to:
- the visible timeline
- the backend tool-result payload

For sensitive tools such as `get_saved_credential`, the frontend now splits output:
- timeline: redacted summary with password hidden
- backend tool result: full structured credential JSON for the model
