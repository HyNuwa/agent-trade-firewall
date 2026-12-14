# 03: Shared Web API Router, Local Server (`npm run ui`), `/SKILL.md`, Attestation & Streamable HTTP `/mcp`

**What to build:**
- `src/web-api.ts`: framework-agnostic HTTP router implementing all endpoints in [spec](../spec.md) §5 (`/api/health`, `/api/scenarios`, `/api/evaluate/recorded`, `/api/evaluate/override`, `/api/evaluate/live`, `/api/parse-message`, `/api/policy/compile`, `/api/policy/approve`, `/api/scout/pools`, `/api/verify-receipt`, `/.well-known/firewall-attestation.json`, `/SKILL.md`, `/llms.txt`, and read-only Streamable HTTP `/mcp`).
- `src/web-server.ts`: local Node HTTP server (`npm run ui`) serving `web/dist/` static assets and mounting `src/web-api.ts`.

See [spec](../spec.md) §4–5, [ADR 0002](../../../docs/adr/0002-web-app-stack-and-vercel-deployment.md), and [ADR 0005](../../../docs/adr/0005-dual-mcp-transport-and-skill-discovery.md).

**Blocked by:** 01, 02

**Status:** ready-for-agent

- [ ] Every `/api/*` endpoint validates inputs strictly, rejects unknown keys on trade intents (`D-GATE`), and returns structured JSON errors.
- [ ] `/api/evaluate/recorded` supports evaluating recorded CoinGecko Pro scenarios under either the default demo policy or a caller-approved policy revision, returning `{ decision, receipt, mcpPayload, saferAlternative? }`.
- [ ] `/api/evaluate/live` uses injected live clients (CoinGecko Pro + Jupiter V2), enforces per-IP rate limiting, never leaks `API_COINGECKO`, and includes CoinGecko attribution.
- [ ] `/.well-known/firewall-attestation.json` publishes the server's Ed25519 attestation public key matching every issued `DecisionReceipt`.
- [ ] `/mcp` handles MCP JSON-RPC `initialize`, `tools/list`, and `tools/call` for `evaluate` (read-only, same schema as stdio MCP) with rate limiting.
- [ ] `/SKILL.md` (with valid YAML frontmatter) and `/llms.txt` return clean, self-contained agent setup documentation referencing the active origin.
- [ ] `test/web-api.test.ts` tests every route in-process with fake `fetch` (zero live network calls), including rate-limit `429`, attestation verification, and key-redaction assertions.
