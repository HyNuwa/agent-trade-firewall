# 06: Vercel Deployment Config, Browser Visual Audit & README Screenshots

**What to build:**
- Add `api/[...path].ts` and `vercel.json` routing `/api/*`, `/SKILL.md`, `/llms.txt`, and `/mcp` to `src/web-api.ts` while serving `web/dist/` statically.
- Run a real browser audit (desktop + mobile) verifying contrast, layout, console errors, and interactive flows.
- Capture 3–4 crisp product screenshots under `docs/screenshots/` and embed them in `README.md` alongside `npm run ui` and live URL documentation.

See [spec](../spec.md) §6–7 and [track-ai-agents-rules.md](../../../docs/track-ai-agents-rules.md).

**Blocked by:** 05

**Status:** ready-for-agent

- [ ] `vercel.json` and `api/[...path].ts` typecheck cleanly and reuse `src/web-api.ts` with zero duplicated logic.
- [ ] Real browser verification confirms zero console errors, zero horizontal overflow on mobile and desktop, readable contrast, and CoinGecko attribution visible on screen.
- [ ] 3–4 screenshots (Firewall BLOCK with Telegram injection, Policy Studio / Pool Scout, Browser Receipt Verifier, Real AI Agent MCP live block) are saved in `docs/screenshots/` and embedded in `README.md`.
- [ ] `npm test`, `npm run typecheck`, `npm run web:build`, and credential scan all pass.
