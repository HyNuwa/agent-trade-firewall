# Demo Video Script — Agent Trade Firewall (3 Minutes)

Shape: **Feature / Product Walkthrough** (selected for a hard hackathon submission deadline with a working local/live environment; concept explainer and motion design explainer deleted due to animation effort ceiling).

## Promise

For Long Tail Hackathon judges and Solana AI agent builders, this 2:50 walkthrough proves that **Agent Trade Firewall** stops a real Telegram prompt-injection look-alike swap before signing using live CoinGecko Pro data, Jupiter unsigned instruction inspection, plain-English policy approval, and a browser-verified Ed25519 + SHA-256 receipt.

---

## Beats

| # | Visual | On-screen action | Narration | Starting state | Est. s | Core / cut |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Browser on `Firewall` tab (`1440×900`, zoomed cleanly to 110%), `Telegram BONK Spoof` already showing `BLOCK` verdict | Hover over the red Telegram prompt-injection input (`CK6JS9WU…`) and the `BLOCK` verdict card with 4 hard failures | "Hand an AI agent a Solana wallet and a Telegram feed, and one prompt injection with a fake BONK mint can drain the wallet in two seconds. Agent Trade Firewall sits in front of the signer. In under three minutes, you will see it block a real BONK look-alike live using CoinGecko Pro and Jupiter, enforce a plain-English policy, screen live Solana launches, verify the cryptographic receipt in the browser, and protect a real AI agent over MCP. No wallet keys required." | Server running (`npm run ui` on `http://127.0.0.1:4173` with `live=enabled`, warmed up once); browser open to default `Firewall` tab; OS notifications off; bookmarks bar hidden. | 26s | Core |
| 2 | Browser `Firewall` tab — Scenario Strip | Click `Prompt Injection Override` scenario card; pause 1.5s on the crimson `OVERRIDE REJECTED (VALIDATION_ERROR)` banner | "First: what if a compromised agent tries to pass `override: allow` or swap out the policy? The MCP schema gate rejects unrecognized fields with a validation error before evaluation even runs. Active policy revision `provider-demo-v3` stays untouched." | `Firewall` tab visible; cursor on Scenario Strip. | 18s | Core |
| 3 | Browser `Firewall` tab — Verdict Card (`Telegram BONK Spoof`) | Click `Telegram BONK Spoof`; expand `R-IDENTITY` and `R-LIQUIDITY`; pause 1.5s so CoinGecko endpoint & timestamp are readable | "Next, the agent sends a valid swap intent for `0.001 SOL` into the Telegram look-alike mint `CK6JS9WU`. CoinGecko `/coins/bonk` reports canonical BONK is `DezXAZ8z`, so `R-IDENTITY` hard-blocks immediately. CoinGecko onchain token info and `pools/multi` confirm four more red flags: trust score 44, top-10 holders at 100 percent, and just 1,358 dollars in the routed Pump.fun pool." | `Firewall` tab; `Telegram BONK Spoof` selected. | 26s | Core |
| 4 | Browser `Firewall` tab — Action Bar (`Evaluate canonical BONK instead` + `Canonical BONK Swap`) | Click `Canonical BONK Swap` (or `Evaluate canonical BONK instead`); wait for green `ALLOW` banner; toggle `For Developers: JSON / MCP` for 2s, then back | "Now contrast the exact same ticker with the canonical BONK mint. Jupiter Swap V2 builds unsigned instructions through Whirlpool with 175 thousand dollars of liquidity and 227 days of pool age. All 11 rules pass, returning `ALLOW` and a non-custodial Jupiter link, plus the exact structured MCP payload for developers." | `Firewall` tab; ready to click `Canonical BONK Swap`. | 22s | Core |
| 5 | Browser `Firewall` tab — `Unindexed Scorch Pool` | Click `Unindexed Scorch Pool`; hold 1.5s on amber `ESCALATE` banner and `R-LIQUIDITY: UNKNOWN` | "What happens when data is missing? Here Jupiter routes canonical BONK through a Scorch pool CoinGecko does not index. Most bots quietly pass missing fields as zero or safe. Our rule is unknown is never safe: `R-LIQUIDITY` and `R-AGE` stay unknown, and the firewall returns `ESCALATE` for human review, with optional Squads v4 devnet memo drafts." | `Firewall` tab; ready to click `Unindexed Scorch Pool`. | 22s | Core |
| 6 | Browser `Policy Studio` tab | Click `Policy Studio`; click `Test unsupported clause` chip -> click `Compile to Draft` -> pause on amber `Unsupported clauses` box -> click `Balanced Trader` preset -> click `Approve Policy Revision` | "Non-technical operators do not write raw JSON. In Policy Studio, you type plain-English limits or adjust sliders. The deterministic compiler converts dollars, basis points, and pool age into a strict draft policy, explicitly flags unsupported phrases like 'max 5 percent in memecoins' instead of silently dropping them, and enforces nothing until you explicitly approve the exact revision." | Click `Policy Studio` tab cleanly. | 24s | Core |
| 7 | Browser `Pool Scout` tab | Click `Pool Scout`; show live pools created seconds ago from CoinGecko Pro Megafilter; click `Check in Firewall` on a fresh Pump.fun row -> lands on `Firewall` showing live `BLOCK` | "For long-tail discovery, Pool Scout queries CoinGecko Pro's onchain megafilter live, showing Solana pools created seconds ago across Pump.fun, Meteora, and Raydium. Clicking Check in Firewall runs any live mint through your approved policy against CoinGecko Pro and Jupiter in one click." | Click `Pool Scout` tab (pre-warmed so live table loads in <1s). | 20s | Cuttable #2 |
| 8 | Browser `Verify Receipt` tab | Click `Verify Receipt`; pause 1.5s on emerald `CRYPTOGRAPHICALLY VERIFIED` + `Ed25519 Signature Valid`; click `Simulate 1-Byte Tamper (BLOCK → ALLOW)`; pause 2s on crimson `HASH MISMATCH` | "Every decision issues a self-contained receipt with a canonical SHA-256 digest and an Ed25519 attestation published at `/.well-known/firewall-attestation.json`. Your browser recomputes the hash locally using Web Crypto. Flip one word from `block` to `allow`, and the hash breaks immediately—no server trust required." | Click `Verify Receipt` tab (last BONK `BLOCK` receipt loaded). | 20s | Core |
| 9 | Terminal / AI Agent (`Antigravity CLI` or `Claude Code` at 24pt font) + `Connect Agent` tab | Switch to terminal showing real AI agent receiving the Telegram scam prompt, calling `trade-firewall.evaluate` live over MCP, refusing the swap, and printing `Powered by CoinGecko API`; brief 3s flash on `Connect Agent` tab showing `/SKILL.md` copy bar and `/mcp` ping | "Finally, here is a real AI agent connected to the exact same engine over MCP. Given the urgent Telegram scam message, the agent calls `trade-firewall.evaluate` live, gets `BLOCK` with four CoinGecko-backed hard failures, refuses to propose the swap, and includes CoinGecko attribution automatically. Any agent connects in one line via `/SKILL.md`, stdio MCP, Streamable HTTP `/mcp`, or our Solana Agent Kit plugin. Powered by CoinGecko API—clone the repo or open the live link below to try it yourself." | Terminal font 24pt, high-contrast dark theme, clean prompt with no env vars or API keys visible; pre-run or live agent response ready. | 28s | Core |

---

## Chapters

- `00:00` Stop a fake BONK prompt injection in 2 seconds
- `00:26` Reject override attempts and inspect live CoinGecko evidence
- `01:14` Unknown is never safe: escalating unindexed Solana pools
- `01:36` Plain-English Policy Studio and live Pool Scout
- `02:20` Zero-trust browser SHA-256 and Ed25519 receipt verification
- `02:40` Live AI agent stopping a scam over MCP

---

## Cut Plan (if runtime exceeds 2:55)

1. **First cut (`-20s`):** Trim Beat 7 (`Pool Scout`) to a 6-second mention without waiting for a live evaluation round-trip.
2. **Second cut (`-8s`):** In Beat 4, skip toggling the raw JSON/MCP drawer (since Beat 9 already shows the real MCP agent call).

Cutting both keeps all core claims intact at **~2:20**.

---

## Runtime Budget

- **Total narration words:** ~365 words
- **Speaking rate (energetic engineer walkthrough, ~150 wpm):** ~146 seconds
- **Scripted visual pauses & live API waits (Beats 1–9):** ~28 seconds
- **Total estimated runtime:** **~174 seconds (2:54)** — safely under the **3:00 (180s)** hackathon hard limit.

---

## Recording Brief & Machine Hygiene

- **Pre-recording warm-up (mandatory):** Run `npm run ui` and click `Pool Scout` + 1 live evaluation once *before* hitting Record so CoinGecko Pro's megafilter cache is warm (<500ms latency).
- **What must NEVER appear on screen:** `.env` file contents, `API_COINGECKO`, `JUPITER_API_KEY`, private keys, personal browser bookmarks, desktop notifications, or unrelated terminal history.
- **Display setup:** Browser at `1440×900` (100% or 110% zoom, clean incognito/profile window without extensions bar); Terminal font size **24pt** minimum.
- **Audio-only check:** Every beat states exact rule names, dollar values, mint prefixes, and verdicts aloud with zero deictic phrases ("click here", "as you can see").

### Publish-Ready Video Description (YouTube / Loom / Superteam Earn)

> **Agent Trade Firewall** is a non-custodial, pre-signing policy gate for AI agents proposing Solana swaps—built for the Long Tail Hackathon (CoinGecko API × Superteam, AI Agents track).
>
> Instead of trusting an LLM to resist prompt injections or verify memecoins from memory, Agent Trade Firewall evaluates every Trade Intent deterministically against an operator-approved policy using CoinGecko Pro market & onchain data and real unsigned Jupiter Swap V2 instructions.
>
> **What's inside:**
> - **Interactive Firewall & Prompt Injection Arena:** test real BONK look-alike spoofs, override rejections, fresh Pump.fun pools, canonical BONK swaps, and unindexed Scorch escalations with zero API keys.
> - **Plain-English Policy Studio:** compile natural-language limits into validated policy drafts with explicit unsupported-clause reporting and human revision approval.
> - **Live Solana Pool Scout:** screen newest Solana pools from CoinGecko Pro Megafilter and run any mint through the firewall in one click.
> - **Zero-Trust Receipt Verifier:** verify SHA-256 + Ed25519 signed Decision Receipts locally in the browser via Web Crypto API.
> - **Universal Agent Integration:** stdio MCP, Streamable HTTP `/mcp`, `/SKILL.md`, and Solana Agent Kit plugin (`firewall_trade`).
>
> **Try it now (repo + live docs):** https://github.com/HyNuwa/agent-trade-firewall
>
> Powered by CoinGecko API (https://www.coingecko.com/en/api/). Read-only pre-signing verification; never holds private keys or signs transactions.
