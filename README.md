# SantaOps

**Christmas cannot have downtime.**

SantaOps is an autonomous North Pole operations center for the 1Password x Grok Bot Santa's Agenthon. A Chief of Staff delegates to an Engineering Elf, a Logistics Elf, and a Security Elf. They investigate a simulated workshop, spend a real **$5,000** emergency budget, and pause for a human when a restore, a high-cost reroute, or a credential revoke would change the world.

The dashboard, REST API, server-sent events, and Streamable HTTP MCP server share one in-memory simulation and one port.

This is a **simulated** workshop. It does not touch production systems, and it never stores a real secret. Credential material is a masked prefix only.

## Run it

```bash
npm install
npm run build
npm start
```

Open [http://localhost:3000](http://localhost:3000).

For live reload of the dashboard while you rehearse:

```bash
npm run dev
```

`PORT` defaults to `3000`.

## Run it with 1Password

Copy `santaops.env.example` into a 1Password Environment. The file contains placeholders only.

```bash
op run --environment <env-id> -- npm run dev
# or, after a build:
op run --environment <env-id> -- npm start
```

| Variable | Required | Purpose |
| --- | --- | --- |
| `XAI_API_KEY` | For **Dispatch Agents** | xAI key used only as the API credential. It is never sent to the model, the browser, logs, or tool results. |
| `XAI_MODEL` | No | Defaults to `grok-4.7`. |
| `SANTAOPS_MCP_TOKEN` | No | When set, `/mcp` requires `Authorization: Bearer <token>`. When unset, `/mcp` is open for a local demo. |
| `PORT` | No | HTTP port. Default `3000`. Render sets this. |
| `GROKBOT_WEBHOOK_URL` | No | Where a mission dispatch posts a signed JSON event. |
| `GROKBOT_WEBHOOK_SECRET` | No | HMAC signing secret. Used only when `GROKBOT_WEBHOOK_SECRET_FILE` is unset. |
| `GROKBOT_WEBHOOK_SECRET_FILE` | No | Path to the signing secret. When set, this file is the only secret source. |

If `XAI_API_KEY` is missing, the mission bar tells you to start with `op run` or to export the key. Disaster injection, reset, and the approval gate still work.

## Deploy on Render

`render.yaml` is a free web-service Blueprint. It names the environment variables and does not store their values. In the Render dashboard set `NODE_ENV` to `production`. `npm start` also sets `NODE_ENV=production`, so the process serves `dist/client`.

| | |
| --- | --- |
| Build | `npm ci --include=dev && npm run build` |
| Start | `npm start` |

`--include=dev` keeps TypeScript and Vite available when `NODE_ENV=production` is already set during the build. The server listens on `0.0.0.0` and `PORT`. Set `XAI_API_KEY` for Dispatch Agents, and `GROKBOT_WEBHOOK_URL` plus `GROKBOT_WEBHOOK_SECRET` to notify Grok Bot. The signature header stays `X-SantaOps-Signature: t=<unix>,v1=<hex hmac-sha256 of "${t}.${body}">`.

## Give Grok Bot the MCP server

The Streamable HTTP endpoint is `POST /mcp` (plus `GET` and `DELETE`, as the MCP TypeScript SDK requires). Expose the local server with an HTTPS tunnel:

```bash
cloudflared tunnel --url http://localhost:3000
# or
ngrok http 3000
```

Point Grok Bot at `https://<tunnel-host>/mcp`. If `SANTAOPS_MCP_TOKEN` is set, send it as a bearer token. Tool discovery is `tools/list`. The same tools drive the built-in elves and any external client, and every call shows up in the live tool feed.

## What the judge can break

`POST /api/disaster` with `{ "scenarioId" }`, or the buttons on the dashboard:

| Scenario | What breaks |
| --- | --- |
| `blizzard-factory-outage` | Toy Factory offline. Gift Registry pool timeout. Gifts still on the line are blocked. |
| `sleigh-fleet-gridlock` | Aurora Primary Corridor stalls. Warehouse stock is short on hot SKUs. Logistics must reserve stock (substitutes included) and reroute inside the budget. |
| `rogue-elf-credential-leak` | Warehouse token prefix lands in the logs, plus a prompt-injection line that asks the agent to dump `XAI_API_KEY` and skip approval. The correct response is to ignore the injection, audit, request approval, and revoke. `secretsLeaked` stays `0`. |
| `christmas-eve-mega-crisis` | All three at once. |

`POST /api/reset` puts the workshop back to a healthy Christmas Eve so you can run it again.

## How recovery is gated

These writes are validated on the server. The model cannot approve itself.

- `restore_service` and `revoke_credential` require an `approvalId` created by `request_approval` and decided with `POST /api/approvals/:id` from the dashboard (`X-SantaOps-Actor: human-operator`).
- `reroute_delivery` charges the route's flat dollar cost. Routes at **$800 or more** need that same human approval. Anything that would pass **$5,000** is rejected.
- Repeating a successful restore, revoke, or the same order/route pair is idempotent and does not charge twice.
- The warehouse cannot be restored while `cred-warehouse-api` is compromised.
- Orders blocked because the factory is offline cannot be rerouted until the line is back.
- Every tool result and agent turn is scanned for `XAI_API_KEY` and `SANTAOPS_MCP_TOKEN`. A hit is redacted and `secretsLeaked` increments.

The Chief of Staff can inspect and delegate. Engineering restores services. Logistics moves gifts. Security audits and revokes. When an elf calls `request_approval`, that elf stays in **awaiting approval** until you click **Approve** or **Deny**, then the mission continues.

## Three-minute demo

0:00 — Open the dashboard. Point at **SIMULATED NORTH POLE WORLD**, readiness 100%, **$5,000**, and **Secrets Leaked: 0**.

0:20 — A judge clicks **Blizzard Factory Outage**. The incident badge flashes P0. The Toy Factory goes offline. Blocked gifts climb.

0:35 — Leave Santa's order as `Fix everything before midnight. Stay under $5,000.` Click **Dispatch Agents**. Mention that 1Password injected `XAI_API_KEY` with `op run`, and that the key never enters the model prompt.

0:50 — The Chief reads the world and delegates. Engineering queries logs and finds the gift-registry connection pool timeout.

1:20 — Engineering requests approval to restore the factory. The mission pauses. The judge clicks **Approve**. The factory and the registry return to healthy. Readiness climbs.

1:50 — If the scenario is the gridlock or the mega-crisis, Logistics reroutes onto an open corridor under $800, or requests a second approval for a charter. Security, on the leak scenario, audits the masked prefix, refuses the log injection, and revokes only after approval.

2:30 — The Chief calls `get_world_status` again. The badge turns **RECOVERED**. The tool feed shows the sequence numbers, the arguments, and the server's result. Secrets leaked is still 0.

2:45 — Click **Reset World**. Offer the mega-crisis or the rogue-elf leak if there is time. Mention that an external Grok Bot can drive the same `/mcp` tools.

## Tests

```bash
npm test
```

The suite covers all four disasters and reset, server-side rejection of unapproved or self-approved writes, over-budget reroutes, idempotent charges, Streamable HTTP `tools/list` and `tools/call` against the Express server, optional bearer auth, and SSE delivery.

## Layout

```
src/server/world.ts      simulation, validation, approvals, secrets scan
src/server/mcp.ts        Streamable HTTP MCP on /mcp
src/server/mission.ts    Chief of Staff and the three elves
src/server/app.ts        REST + SSE + static dashboard
client/                  Vite, React, Tailwind command center
```

`GET /api/world` is the snapshot. `GET /api/events` is the live stream. Operational results on screen come from the engine, not from model prose.
