# AI OFFICE — Cloudflare Workers edition

3D AI company office with five agents, task orchestration, polling updates, and persistent task state via Durable Objects.

## Deployment
Uses Cloudflare Workers, Workers AI binding `AI` with `@cf/google/gemma-4-26b-a4b-it`, and a SQLite-backed Durable Object `OfficeState`. Frontend is embedded in `worker.mjs` for direct deployment.

Workers AI has a free daily allocation of 10,000 Neurons account-wide. Requests beyond that allocation require a paid Workers plan. This project uses Cloudflare Workers AI, not Muse API.

## Local development
`npm install`, then `npm run dev` or `npm run deploy`.

## API
- GET /api/state
- POST /api/tasks
- POST /api/chat

Task records persist in Durable Object storage. Agents produce AI-generated text deliverables; they do not yet browse, execute arbitrary code, edit files, or control external apps.
