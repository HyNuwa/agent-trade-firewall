# 0005: Dual MCP transport (stdio + Streamable HTTP) and `/SKILL.md` agent discovery

Alongside the existing local `stdio` MCP server (`src/mcp-server.ts`), the Web server exposes a read-only **Streamable HTTP MCP** endpoint at `/mcp` and a machine-readable agent onboarding document at `/SKILL.md` (plus `/llms.txt`). Both MCP transports register the exact same `evaluate` tool schema and call the same underlying evaluation workflow, while `/mcp` adds a second read-only discovery tool (`list_presets` / `inspect_policy`) and enforces strict rate limiting and read-only guardrails.

## Considered Options

- **Keep `stdio` MCP only:** Rejected because browser-based and remote AI clients (such as ChatGPT Connectors or cloud agent runtimes) cannot spawn local `node` subprocesses, and judges testing remotely cannot connect an assistant to the live URL.
- **Replace `stdio` with HTTP only:** Rejected because local coding agents (Claude Code via `.mcp.json`, Antigravity CLI via `mcp_config.json`, Codex CLI, Cursor) rely on zero-port local `stdio` servers with local `.env` secrets.

## Consequences

- Local agents keep zero-network-exposure `stdio` operation with the user's own keys; remote agents and one-line skill setups can connect directly to the deployed `/mcp` endpoint or read `/SKILL.md`.
- Public `/mcp` and `/api/evaluate/live` endpoints must enforce per-IP rate limits and strict input size caps so a public demo URL cannot exhaust the CoinGecko Analyst key quota (500 RPM).
- No signing, private keys, or Squads writes are ever exposed over the public unauthenticated `/mcp` HTTP endpoint.
