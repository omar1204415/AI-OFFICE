# AI OFFICE — 3D AI Company (Prototype)

A browser-based 3D office with an interactive workspace, five visible staff agents, task assignment, status monitoring, agent inspector, and a Node.js backend.

## Run it

1. Install Node.js 18.17 or newer.
2. Extract this folder.
3. Double-click `start.bat` on Windows, or run:

   ```bash
   node server.js
   ```

4. Open `http://localhost:4173`.

The 3D library (Three.js) and Google Fonts are loaded from CDNs, so the first run needs an internet connection.

## Demo mode and real AI mode

- Without an API key, the app runs in **DEMO MODE**. You can explore the 3D office, submit sample tasks, watch assignments and state changes, and inspect the flow. Outputs are explicitly marked as simulated; they are not AI-generated work.
- To enable model-backed planning and employee responses, make a local copy of `.env.example` named `.env`, then add the provider API key to `OPENAI_API_KEY`. Keep `.env` private and never upload it to GitHub. The server reads it and calls the OpenAI Responses API. `OPENAI_MODEL` can be changed to a model available to the API project.
- API use may incur separate charges under the API provider account. A parent/guardian should manage any account, credentials, and billing.

## What is real in this prototype

- The office scene is rendered in Three.js, with orbit/zoom controls and clickable employee characters.
- The Node server maintains in-memory tasks, employee statuses and a live Server-Sent Events feed.
- With a configured API key, NOVA asks the model to create a work plan; the assigned agents each generate a text result using their role instructions.

## Current limitations

- Tasks and activity logs are stored in server memory and reset when the server restarts.
- AI agents currently produce text-based plans and deliverables. They do not browse the web, execute code, edit files, deploy websites, or control external apps yet. Those capabilities require explicit tool integrations and permission controls.
- The 3D employees use generated procedural geometry and animations, not final rigged character models. The room and UI are the first visual pass and can be refined in later iterations.
- This prototype is local-first and has no user authentication or multi-user hosting configuration.

## Main files

- `index.html` — 3D office, UI and browser logic.
- `server.js` — local API, live event stream, task orchestrator and optional Responses API integration.
- `.env.example` — template for server-only environment values.
