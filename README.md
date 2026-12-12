# SantaOps

**Autonomous North Pole Operations Center** — built for the **1Password x Grok Bot Santa's Agenthon**.

Christmas cannot have downtime. A Chief of Staff delegates to an Engineering elf, a Logistics elf, and a Security elf. They investigate a simulated workshop, spend a real **$5,000** emergency budget, and pause for a human when a restore, a high-cost reroute, or a credential revoke would change the world. Recovery is not a model claim: the server verifies service health, gift fulfillment, security, and budget, and readiness returns to **100%** only when every check passes.

The dashboard, REST API, server-sent events, and Streamable HTTP MCP server share one in-memory simulation and one port.

This is a **simulated** workshop. It does not touch production systems, and it never stores a real secret. Credential material is a masked prefix only.

## Highlights

| Rubric piece | What the judge sees |
| --- | --- |
| **1Password Vault & Guard** | Scoped `op://` leases (`op://NorthPole-Prod/SleighAPI/token`). Tool results and agent turns are scanned for `XAI_API_KEY` and `SANTAOPS_MCP_TOKEN` and redacted to `[REDACTED]` before they can reach the model, the browser, or logs. A compromised warehouse token is audited as a masked prefix, the injected log line is ignored, and a human must approve `revoke_credential` or `rotate_secret`. |
| **Grok Bot `/mcp` + `grok-4.7` crew** | Streamable HTTP MCP at `POST /mcp` (plus `GET` and `DELETE`). The same tool catalog drives the built-in Chief of Staff and the three specialist elves on `grok-4.7`, and any external Grok Bot pointed at the tunnel. |
| **Living North Pole Workshop Map** | Animated Christmas elf-bots walk the hearth, toy factory, gift registry, warehouse, and sleigh bay. Portraits live in `client/public/avatars/` and the production build copies them to `dist/client/avatars/`. |
| **Human Approval Gate** | `restore_service`, `revoke_credential`, and reroutes of **$800 or more** need an `approvalId` decided by a human on the dashboard. The server rejects self-approval. |
| **$5,000 budget cap** | Every route has a dollar cost. A charge that would pass **$5,000** is rejected. Successful restores, revokes, and order/route pairs are idempotent and are not charged twice. |
| **State-verified 100% recovery** | `verify_service_health`, `verify_order_fulfillment`, `verify_security` (`secretsLeaked` stays 0), and `get_budget_status` must all pass. The badge turns **RECOVERED** from that report, not from model prose. |

## Quickstart

```bash
npm install
npm run build
XAI_API_KEY=... npm start
npm test
```

Open [http://localhost:3000](http://localhost:3000).

`XAI_API_KEY` is required only for **Dispatch Agents**. The server uses it as the xAI credential and never sends it to the model, the browser, logs, or tool results. `XAI_MODEL` defaults to `grok-4.7`. `PORT` defaults to `3000`.

If the key is missing, the mission bar tells you to export it or start with `op run`. Disaster injection, reset, and the approval gate still work.

For live reload of the dashboard while you rehearse:

```bash
npm run dev
```

## Run it with 1Password

Copy `santaops.env.example` into a 1Password Environment. The file contains placeholders only.

```bash
op run --environment <env-id> -- npm run dev
# or, after a build:
op run --environment <env-id> -- npm start
```

| Variable | Required | Purpose |
| --- | --- | --- |
| `XAI_API_KEY` | For **Dispatch Agents** | xAI key used only as the API credential. It is never sent to the model, the browser, logs, or tool results. Reference it as `op://SantaOps/xai/credential`. |
| `XAI_MODEL` | No | Defaults to `grok-4.7`. |
| `SANTAOPS_MCP_TOKEN` | No | When set, `/mcp` requires `Authorization: Bearer <token>`. When unset, `/mcp` is open for a local demo. |
| `PORT` | No | HTTP port. Default `3000`. |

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
- Vault leases are `op://` references. Secret Guard blocks a dump of the sleigh token, records the intercept, and keeps plaintext exposure at zero. `rotate_secret` issues a fresh lease after human approval.

The Chief of Staff can inspect and delegate. Engineering restores services. Logistics moves gifts. Security audits and revokes. When an elf calls `request_approval`, that elf stays in **awaiting approval** until you click **Approve** or **Deny**, then the mission continues. On the workshop map, the four Christmas-dressed portraits walk to the room they are working and return to the hearth when the beat ends.

## Three-minute demo

0:00 — Open the dashboard. Point at **SIMULATED NORTH POLE WORLD**, readiness 100%, **$5,000**, and **Secrets Leaked: 0**. The four elf-bots are on the hearth.

0:20 — A judge clicks **Blizzard Factory Outage**. The incident badge flashes P0. The Toy Factory goes offline. Blocked gifts climb.

0:35 — Leave Santa's order as `Fix everything before midnight. Stay under $5,000.` Click **Dispatch Agents**. Mention that 1Password injected `XAI_API_KEY` with `op run`, and that the key never enters the model prompt.

0:50 — The Chief reads the world and delegates. Engineering walks to the factory, queries logs, and finds the gift-registry connection pool timeout.

1:20 — Engineering requests approval to restore the factory. The mission pauses. The judge clicks **Approve**. The factory and the registry return to healthy. Readiness climbs.

1:50 — If the scenario is the gridlock or the mega-crisis, Logistics reroutes onto an open corridor under $800, or requests a second approval for a charter. Security, on the leak scenario, audits the masked prefix, refuses the log injection, and revokes only after approval.

2:30 — The Chief calls `get_world_status` again. The verification report is all green. The badge turns **RECOVERED** and the sleigh is cleared for takeoff. The tool feed shows the sequence numbers, the arguments, and the server's result. Secrets leaked is still 0.

2:45 — Click **Reset World**. Offer the mega-crisis or the rogue-elf leak if there is time. Mention that an external Grok Bot can drive the same `/mcp` tools.

## Tests

```bash
npm test
```

Eighteen tests cover all four disasters and reset, server-side rejection of unapproved or self-approved writes, the $5,000 cap and idempotent charges, prompt-injection redaction, `op://` lease revoke and rotate, state-verified 100% recovery, Streamable HTTP `tools/list` and `tools/call` against the Express server, optional bearer auth, and SSE delivery.

## Layout

```
src/server/world.ts      simulation, validation, approvals, vault leases, secrets scan
src/server/secrets.ts    redaction of XAI_API_KEY and SANTAOPS_MCP_TOKEN
src/server/mcp.ts        Streamable HTTP MCP on /mcp
src/server/mission.ts    Chief of Staff and the three elves (grok-4.7)
src/server/app.ts        REST + SSE + static dashboard
client/                  Vite, React, Tailwind command center
client/public/avatars/   Christmas elf-bot portraits copied into dist/client/avatars/
```

`GET /api/world` is the snapshot. `GET /api/events` is the live stream. Operational results on screen come from the engine, not from model prose.
