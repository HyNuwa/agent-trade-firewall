# 05: Policy Studio, Live Pool Scout, Browser Receipt Verifier & Agent Connect Hub

**What to build:** Complete the remaining 4 tabs of the Web UI:
- **Policy Studio:** 3 presets + plain-English policy compiler + synchronized visual sliders/toggles + unsupported-clause warnings + explicit **Approve Policy Revision** gate + JSON export.
- **Pool Scout:** live CoinGecko Pro Megafilter table with DEX filter pills (`All`, `Pump.fun`, `Whirlpool`, `Raydium`, `Meteora`), provenance indicator, and 1-click **"Run Firewall"** action per pool.
- **Verify Receipt:** client-side Web Crypto API SHA-256 verifier (`crypto.subtle.digest`) with **"Load Last Evaluation"**, **"Load Sample Receipt"**, and **"Simulate 1-Byte Tamper (BLOCK → ALLOW)"** proof button.
- **Connect Agent:** one-line `/SKILL.md` setup banner + tabbed copyable snippets for Claude Code, Antigravity CLI, Codex CLI, Streamable HTTP `/mcp`, and Solana Agent Kit.

See [spec](../spec.md) §3, §6.

**Blocked by:** 04

**Status:** ready-for-agent

- [ ] Approving a custom policy in **Policy Studio** immediately updates the active policy revision badge in the header and governs subsequent evaluations in **Firewall** and **Pool Scout**.
- [ ] **Pool Scout** displays live CoinGecko Pro pools (or labeled recorded fallback) and evaluates any clicked pool Mint inside the Firewall.
- [ ] **Verify Receipt** recomputes SHA-256 strictly in the browser via Web Crypto API and switches from `VERIFIED` to `TAMPERED` when 1 byte is altered.
- [ ] **Connect Agent** provides copy-to-clipboard configs for all 5 agent surfaces plus direct links to `/SKILL.md` and `/llms.txt`.
