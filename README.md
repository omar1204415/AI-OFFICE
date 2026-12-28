# AI OFFICE — 3D company workspace

AI OFFICE is a single-owner 3D company workspace with a Three.js office, team members, tasks, per-agent conversations and provider configuration.

## AI provider setup

Open **AI SETTINGS** in the website, choose your provider, enter its API key and the model ID available to your account, then use **Test connection** before saving.

Supported providers:
- **Meta Muse Model API** — Base URL: `https://api.meta.ai/v1`; Muse Spark model IDs such as `muse-spark-1.3`; OpenAI-compatible Chat Completions.
- **Anthropic Claude API** — Base URL: `https://api.anthropic.com`; Anthropic Messages API.
- **OpenAI API** — Base URL: `https://api.openai.com/v1`; OpenAI Responses API.
- **Custom API** — HTTPS endpoint using OpenAI Chat Completions, OpenAI Responses, or Anthropic Messages.
- **Cloudflare Workers AI** — optional; supply a model ID from the Cloudflare account.

API keys are stored server-side in Durable Object storage after AES-GCM encryption with a key derived from the owner secret. They are not returned to the browser after saving. Never paste account passwords, session cookies, or API keys into source files or public chats.

OpenAI API usage is billed separately from ChatGPT subscriptions. Claude API access uses an Anthropic Console API key. Meta Muse uses a Meta Model API key.

## Chat and tasks

Team chat streams provider output where the provider supports SSE, and each employee has a separate saved conversation history. Task orchestration creates a plan with NOVA and generates text deliverables through the selected model.

The current employees create plans, analyses, drafts and code as model outputs. Browser automation, general web browsing, shell execution, file-system access, and third-party app actions are not enabled unless separately implemented and permissioned.

## Deployment

- Cloudflare Worker: `ai-office`
- Entry point: `worker.mjs`
- Durable Object: `OfficeState` (SQLite-backed)
- Bindings: `OFFICE_STATE`; optional `AI`
- Local development: `npm install`, then `npm run dev`
- Deploy: `npm run deploy`

Configure the `OFFICE_MASTER_SECRET` as a Worker secret. Do not commit it.
