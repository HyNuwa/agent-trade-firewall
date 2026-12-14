# 0002: Web application stack and dual local/Vercel deployment

We build the Web UI as a React + TypeScript + Tailwind CSS v4 single-page application bundled with Vite under `web/`, backed by a thin HTTP API layer (`src/web-server.ts` for local `npm run ui` and thin Vercel serverless handlers under `api/` that call the same shared request router in `src/web-api.ts`). The existing Node 24 TypeScript core under `src/` remains framework-agnostic and keeps its zero-build `node --test` execution path.

## Considered Options

- **Next.js App Router monolith:** Rejected because converting the root repository into a Next.js workspace would fight the existing native TypeScript execution (`node src/*.ts` on Node 24 with `.ts` extensions in imports), risk breaking the 163 existing tests and MCP/Agent Kit entry points, and slow down iteration under a 24-hour deadline.
- **Vanilla HTML/CSS/JS served directly from `node:http` with no bundler:** Rejected because building a rich multi-view application (interactive policy studio, live pool scout, prompt-injection arena, receipt verifier, and agent setup hub) without typed components, icons, and Tailwind v4 utilities leads to fragile DOM code and poor visual craft.
- **Browser-only SPA calling CoinGecko and Jupiter directly:** Rejected because it would require exposing `API_COINGECKO` in client-side requests or forcing every judge to supply their own CoinGecko Pro key, and it could not run the Node-only core or record/replay modules directly.

## Consequences

- `npm test`, `npm run typecheck`, `npm run demo`, `npm run mcp:server`, and `npm run agent-kit:demo` continue working identically with zero impact from frontend tooling.
- Both `npm run ui` (local Node HTTP server) and Vercel deployment share one pure HTTP router (`src/web-api.ts`), so every API endpoint is testable in-process without opening sockets or calling external APIs.
- Judges can either open the live deployed URL with zero setup (running both recorded Pro scenarios and server-backed live checks) or run `npm run ui` locally from the README.
