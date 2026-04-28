# AI Browser Agent Frontend

Chrome Extension (Manifest V3) for the AI Browser Agent system.

This frontend is responsible for UI and browser execution. The planning "brain" runs in the backend.

## What This Frontend Does

- Provides authentication UI (login/signup) in the side panel.
- Stores backend JWT session in `chrome.storage.local`.
- Collects page state from the active tab.
- Executes browser actions locally using Chrome APIs (`debugger`, `tabs`, `scripting`).
- Sends tool results back to backend run endpoints.
- Manages settings pages for user profile and saved credentials.

## What It Does Not Do

- No LangChain orchestration in the extension.
- No direct OpenAI API calls in the extension.
- No long-lived planning logic in the extension.

## Tech Stack

- Vite
- TypeScript
- `@crxjs/vite-plugin`
- Chrome Extension Manifest V3

## Project Structure

```text
src/
├── background/      # Browser action executor + page-state collector
├── content/         # Content script (highlighter / page hooks)
├── config/          # Environment/config helpers
├── shared/          # API clients, auth storage, contracts, types
├── sidepanel/       # Main UI (auth, chat loop, settings)
└── tools/           # Bridge from sidepanel to background worker
```

## Prerequisites

- Node.js 18+ (Node.js 20+ recommended)
- npm 9+ (or compatible)
- Running backend API
- Google Chrome (or Chromium-based browser with extension developer mode)

## Environment Variables

Create `.env` in this folder:

```env
VITE_BACKEND_URL=http://127.0.0.1:8000
```

`VITE_BACKEND_URL` should point to your backend base URL.

## Setup and Run

1. Install dependencies:

```bash
npm install
```

2. Build the extension:

```bash
npm run build
```

3. Load extension in Chrome:
   - Open `chrome://extensions`
   - Enable **Developer mode**
   - Click **Load unpacked**
   - Select this folder's `dist/` directory

4. Open the extension side panel and authenticate.

## Available Scripts

- `npm run dev` - Start Vite dev mode for extension development.
- `npm run build` - Type-check and build production assets into `dist/`.
- `npm run preview` - Preview built assets using Vite preview server.

## Backend Contract (Used by Frontend)

- Auth:
  - `POST /auth/signup`
  - `POST /auth/login`
- Agent run loop:
  - `POST /agent/runs`
  - `POST /agent/runs/{session_id}/continue`
  - `POST /agent/runs/stream`
  - `POST /agent/runs/{session_id}/continue/stream`
- Settings:
  - `GET /settings/profile`
  - `PUT /settings/profile`
  - `GET /settings/credentials/providers`
  - `GET /settings/credentials`
  - `POST /settings/credentials`
  - `PUT /settings/credentials/{credential_id}`
  - `DELETE /settings/credentials/{credential_id}`
  - `POST /settings/credentials/resolve-current-site`

## Permissions Summary

The extension requires:

- `activeTab`, `tabs`, `scripting` for tab/page interactions
- `debugger` for controlled browser action execution
- `storage` for local session/token persistence
- `sidePanel` for the main UI experience
- `host_permissions: <all_urls>` for cross-site automation support

## Troubleshooting

- If login fails, verify `VITE_BACKEND_URL` and backend CORS/configuration.
- If no actions run, ensure extension is loaded from the latest `dist/` build.
- If side panel appears stale, reload the extension from `chrome://extensions`.
- If tool execution fails on a page, refresh the page and retry the run.

## Related Docs

- `docs/frontend-architecture.md`
- `docs/backend-contract.md`
