# AI Browser Agent Frontend

Chrome extension frontend for the project. This repo no longer contains the agent runtime.

What the frontend does:
- handles login/signup UI
- stores the JWT session in `chrome.storage.local`
- collects page tree state from the active tab
- executes browser actions locally through the Chrome debugger/CDP
- calls the backend `/agent/step` API to get the next planned action

What the frontend does not do anymore:
- no LangChain agent
- no OpenAI calls
- no tool-planning logic in the extension

## Structure

```text
src/
├── background/      # browser action executor and page-state collector
├── content/         # visual element highlighter
├── config/          # frontend env config
├── shared/          # API/auth/agent/protocol types
├── sidepanel/       # auth + agent UI
└── tools/           # browser bridge to the background worker
```

## Environment

Create `.env` with:

```env
VITE_BACKEND_URL=http://127.0.0.1:8000
```

## Commands

Install:

```bash
npm install
```

Build:

```bash
npm run build
```

Load the built `dist/` folder in `chrome://extensions`.
