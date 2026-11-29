# NEXUS INFINITY AI 2.0 — Foundation

This directory is an isolated version 2.0 foundation. The existing root `index.html` and live version 1.0 are not replaced.

## Included
- Responsive Android/desktop web UI.
- Gemini Interactions API chat endpoint in a Cloudflare Worker; Gemini key stays server-side. Requests use stateless mode (`store: false`).
- Browser-local personal memory (not cloud-synced).
- Agent task planning with human review. Approval is a record only; no external task execution is implemented.
- Read-only mining telemetry API and D1 schema. This app does not mine Bitcoin.
- API access token gate and exact-origin CORS check.

## Not yet implemented
- Real multi-user authentication.
- Cloud-synced memory and document retrieval.
- Agent tool execution with granular permissions.
- Subscription billing.
- Physical ASIC or mining-pool connection.
- Local/offline language model.
- Production security review and automated tests.

## 1. Create the D1 database
From a terminal with Wrangler installed and authenticated:

```bash
cd nexus-v2
npx wrangler d1 create nexus-infinity-ai-v2
```

Copy the returned database ID into `wrangler.toml`, replacing `REPLACE_WITH_YOUR_D1_DATABASE_ID`.

Apply the schema:

```bash
npx wrangler d1 execute nexus-infinity-ai-v2 --file=./schema.sql
```

## 2. Configure Worker secrets
Create strong random tokens. Never commit them.

```bash
npx wrangler secret put GEMINI_API_KEY
npx wrangler secret put NEXUS_ACCESS_TOKEN
npx wrangler secret put MINING_INGEST_TOKEN
```

The `GEMINI_API_KEY` is obtained from Google AI Studio. The default is `gemini-3.8-flash`; set `GEMINI_MODEL` to another currently available model enabled for your project if needed. This foundation uses Google's recommended Interactions API.

## 3. Configure and deploy
Set `APP_ORIGIN` in `wrangler.toml` to the exact HTTPS origin hosting the v2 app (no trailing slash). Then:

```bash
npx wrangler deploy
```

Open `index.html` on an HTTPS static host. In Settings, enter the deployed Worker API URL and your `NEXUS_ACCESS_TOKEN`.

## 4. Mining telemetry contract
A trusted machine-side bridge can POST JSON to `/api/mining/ingest`:

```json
{
  "workerName": "asic-01",
  "pool": "your-pool-name",
  "hashrate": 100000000000000,
  "temperature": 65,
  "acceptedShares": 120,
  "rejectedShares": 1
}
```

Use `MINING_INGEST_TOKEN` as the Bearer token. Do not put it in the browser. This endpoint only records telemetry; it does not configure a miner, submit shares, control hardware, or guarantee payouts.

## Security notes
- Keep Gemini and mining secrets in Cloudflare Worker secrets.
- The browser access token is a temporary single-owner gate, not a customer authentication system.
- CORS is not authentication; the Worker token is the access check.
- Do not put wallet seed phrases, private keys, passwords, or payment credentials into NEXUS.
- The D1 `user_memory` table is reserved. Do not use it until authenticated user identity and per-user ownership checks exist.
- Review rate limits, abuse protection, logging, privacy, and data retention before public launch.

## Free-first note
Cloudflare and Gemini quotas and pricing can change. Free availability is limited, not unlimited. Monitor usage and set spending limits where available.
