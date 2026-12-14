# 04: Web UI Shell & Interactive Firewall / Prompt Injection Arena

**What to build:** Scaffold `web/` (React + TypeScript + Vite + Tailwind CSS v4 + `@phosphor-icons/react`), implement the dark security-console design system, single-line top navigation, CoinGecko attribution footer, and the default **Firewall** workspace tab.

See [spec](../spec.md) §6.

**Blocked by:** 03

**Status:** ready-for-agent

- [ ] `web/` builds cleanly (`npm run web:build`) without affecting root `npm test` or `npm run typecheck`.
- [ ] Single dark theme locked (`#090B0E` obsidian canvas, crisp emerald `#10B981` accent, emerald/amber/crimson semantic verdict tokens only, zero AI-purple gradients, `tabular-nums` for figures).
- [ ] Scenario strip lets any judge click all 5 recorded CoinGecko Pro scenarios (`override`, `lookalike`, `young`, `healthy`, `unindexed`) with zero keys.
- [ ] Input toggle supports both **Paste Telegram / X Message** (highlighting prompt-injection phrases and extracted Mint) and **Direct Mint & Amount** live evaluation.
- [ ] Verdict card displays verdict banner, `LIVE`/`RECORDED` badge, plain-English summary, expandable 11-rule evidence table, informational Top Traders table, MCP JSON inspector drawer, **"Evaluate Canonical Mint"** (`D-ALTERNATIVE`) on identity mismatch, non-custodial **"Open in Jupiter"** link on `ALLOW` only, and inline CoinGecko attribution.
