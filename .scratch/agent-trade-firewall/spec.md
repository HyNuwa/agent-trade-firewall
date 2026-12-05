# Spec: Agent Trade Firewall

Status: ready-for-agent

Hackathon: Long Tail (CoinGecko API x Superteam), **AI Agents** track. Build window 1–15 Dec 2026, 23:59 UTC. Rules: `docs/track-ai-agents-rules.md`.

## Problem Statement

Autonomous agents are being handed Solana wallets and told to trade. Before signing, nothing checks whether the trade makes sense. An agent can be talked into a bad swap by a prompt injection ("buy this token now, it's urgent"), by a ticker that resolves to a look-alike mint, by a pool with $800 of liquidity, or by a quote far away from the real market price. Today the only defenses are rules hard-coded per bot, or a plain "price check" that looks at one number. When a token is too new to have data, most checks quietly pass it.

The people who suffer from this are the operators who give an agent capital: individual builders running a trading agent, and teams or DAOs that let an agent touch a treasury. They want to delegate, but they need hard limits that a language model cannot argue its way around, and they need to see *why* a trade was stopped.

## Solution

A pre-signing firewall that sits between an agent and its wallet. Every trade intent goes through it before anything is signed. The firewall evaluates the trade against the operator's policy using live CoinGecko market and onchain data, and returns one of three decisions:

- **Allow**: the trade passes every rule.
- **Block**: the trade breaks a rule. The firewall gives the reasons and, when possible, a safer alternative (smaller size, different pool).
- **Escalate**: the trade is outside policy but may be legitimate, or the data needed to judge it is unknown. Instead of failing, the firewall drafts a Squads multisig proposal so a human can approve or reject it.

Every reason cites the CoinGecko figure behind it (value, endpoint, timestamp). Unknown data is never treated as safe.

The operator writes the policy in plain language ("never more than $200 a day, nothing younger than 7 days, max 5% in memecoins"). An LLM compiles it into a strict JSON policy, the operator reviews and approves it, and from then on deterministic code enforces it. The LLM acts at configuration time, never at signing time.

The firewall ships as an MCP server and a Solana Agent Kit plugin, so any agent (Claude, Cursor, Codex, custom runtimes) can call it.

## User Stories

1. As an agent operator, I want every swap my agent attempts to be checked before signing, so that a single bad decision can't drain the wallet.
2. As an agent operator, I want the firewall to compare the swap quote with CoinGecko's market price, so that manipulated or stale quotes are caught.
3. As an agent operator, I want to set the maximum allowed gap between the quote and the market price, so that the tolerance matches how I trade.
4. As an agent operator, I want trades on look-alike tokens blocked, so that "buy USDC" never resolves to a fake mint with the same symbol.
5. As an agent operator, I want the token's mint checked against CoinGecko's canonical contract address when the asset is listed, so that impersonation is detected by data and not by name.
6. As an agent operator, I want the order size compared with the pool's liquidity, so that my agent doesn't move a thin pool against itself.
7. As an agent operator, I want a minimum pool liquidity rule, so that tokens without real depth are rejected.
8. As an agent operator, I want a minimum token or pool age rule, so that tokens launched minutes ago are not bought automatically.
9. As an agent operator, I want trades blocked when the token still has mint or freeze authority, so that the supply or my balance can't be manipulated after I buy.
10. As an agent operator, I want trades blocked when the token is flagged as a honeypot, so that my agent can't buy something it cannot sell.
11. As an agent operator, I want a minimum GeckoTerminal trust score rule, so that low-quality tokens are filtered out with one threshold.
12. As an agent operator, I want a maximum top-10 holder concentration rule, so that tokens controlled by a handful of wallets are avoided.
13. As an agent operator, I want a maximum developer holding rule, so that tokens where the creator holds a large share are avoided.
14. As an agent operator, I want the firewall to inspect the token's top traders, so that tokens dominated by bot-like wallets are flagged.
15. As an agent operator, I want unknown or missing data to escalate instead of pass, so that brand-new tokens without data are never treated as safe.
16. As an agent operator, I want a per-trade spending cap, so that one trade can't exceed what I'm willing to risk.
17. As an agent operator, I want a daily spending cap, so that many small trades can't add up to a large loss.
18. As an agent operator, I want an allowlist of Solana programs, so that the agent can only interact with venues I trust.
19. As an agent operator, I want the transaction simulated before signing, so that unexpected balance changes are caught.
20. As an agent operator, I want each decision to list every rule that failed and the data behind it, so that I understand exactly why a trade was stopped.
21. As an agent operator, I want each figure in a decision to cite its CoinGecko source and timestamp, so that I can verify it myself.
22. As an agent operator, I want a blocked trade to suggest a safer alternative when one exists, so that the agent can still reach its goal within policy.
23. As an agent operator, I want to write my policy in plain language, so that I don't have to learn a policy format.
24. As an agent operator, I want to review the compiled policy before it takes effect, so that I approve exactly what will be enforced.
25. As an agent operator, I want a policy that fails validation to be rejected with a clear error, so that a malformed policy can never be enforced.
26. As an agent operator, I want the LLM to have no say at signing time, so that a prompt injection can't loosen my policy.
27. As a treasury signer, I want an escalated trade to arrive as a Squads proposal, so that a human can approve it with the multisig we already use.
28. As a treasury signer, I want the proposal to include the firewall's reasons and data, so that I can decide quickly without investigating from scratch.
29. As an agent developer, I want to call the firewall as an MCP tool, so that I can add it to any MCP-capable agent without custom code.
30. As an agent developer, I want a Solana Agent Kit plugin, so that agents built on that kit are protected with minimal changes.
31. As an agent developer, I want the firewall's decision as structured data, so that my agent can react to it programmatically.
32. As an agent developer, I want to run the firewall against recorded data, so that I can test my agent's behavior without hitting the live API.
33. As an agent operator, I want a log of every decision (allowed, blocked, escalated), so that I can audit how my agent behaved over time.
34. As a hackathon judge, I want to see a prompt injection attempt blocked live with reasons, so that the value of the firewall is obvious in the demo.
35. As a hackathon judge, I want to run the project from the README, so that I can verify it works end to end.

## Implementation Decisions

- **Language and runtime:** TypeScript on Node.js. The Solana Agent Kit, the MCP SDK, the Squads SDK and the CoinGecko TypeScript SDK are all TypeScript, so one language covers the whole build.
- **Core module (policy engine):** one deep module with one public entry point, `evaluate(tradeIntent, policy) → decision`. It contains every rule and is the only place rule logic lives.
- **Decision shape:** a verdict (`allow` | `block` | `escalate`), a list of rule results (rule id, pass/fail/unknown, message), the evidence for each (value, CoinGecko endpoint, timestamp), and an optional alternative.
- **Ports (injected adapters):** market data (CoinGecko), quote (Jupiter), and chain (Solana RPC for simulation and Squads). The core never calls the network directly.
- **Unknown-is-not-safe:** any rule whose input is missing, null or reported as unknown returns `unknown`. Any `unknown` result makes the verdict at least `escalate`.
- **CoinGecko data sources (verified against the live API on 2026-12-05):**
  - Market price: `/simple/price` and `/onchain/simple/networks/solana/token_price/{address}`.
  - Canonical mint: `/coins/{id}`, using `platforms.solana`.
  - Liquidity and pool age: `/onchain/networks/solana/tokens/{address}/pools` (`reserve_in_usd`, `pool_created_at`, volume).
  - Token security: `/onchain/networks/solana/tokens/{address}/info` (`gt_score`, `mint_authority`, `freeze_authority`, `is_honeypot`, `developer_holding_percentage`, `holders.distribution_percentage.top_10`).
  - Trader forensics: `/onchain/networks/solana/tokens/{address}/top_traders`, which returns realized PnL and buy/sell counts per wallet. It returns 404 for tokens without trader data, which counts as `unknown`. Holder PnL from `top_holders` came back null in tests, so the build does not rely on it.
- **Policy:** a versioned JSON schema with every threshold explicit. The LLM compiles plain language into this schema. Strict validation rejects unknown fields and out-of-range values. Only an approved policy is used.
- **Escalation:** on `escalate`, the chain adapter drafts a Squads proposal that carries the trade and the decision's reasons.
- **Delivery surfaces:** a thin MCP server and a thin Solana Agent Kit plugin, both of which only translate input and output around `evaluate`.
- **Decision log:** every decision is stored with its inputs and evidence.
- **Secrets:** the CoinGecko key is read from the environment (`API_COINGECKO`). It is never logged or committed.
- **Attribution:** CoinGecko data is attributed wherever it is shown, following the attribution guide.

## Testing Decisions

- A good test exercises external behavior only: given a trade intent, a policy and the market data, it asserts the verdict, the failed rules and the cited evidence. It never asserts on internal helpers.
- **Main seam:** `evaluate`. Every rule gets tests through it, with pass, fail and unknown cases.
- **Fixtures:** the market data port is replaced with recorded responses from the real CoinGecko API. The 2026-12-05 probe already covers an established token (BONK), a pump.fun token with trader data, and a minutes-old token whose security flags are null or `unknown`.
- **Secondary seam:** policy validation. Valid compiled policies are accepted, and malformed ones are rejected with a clear error. The LLM output itself is not tested.
- **Delivery surfaces:** the MCP server, the Agent Kit plugin and the Squads escalation each get one smoke test that proves they pass input through to `evaluate` and return its decision.
- **Prior art:** none yet. This is a new repo.

## Out of Scope

- A launchpad, bonding curves or agent tokens.
- Agent vaults or pooled capital.
- An x402 marketplace between agents.
- Routing inference to decentralized compute (DePIN).
- A public leaderboard or "Proof-of-Agent" scoring.
- Hosting agents 24/7 on behalf of users.
- Holder-level PnL forensics from `top_holders`, until the data is confirmed to be populated.

## Further Notes

- Planned demo (3 minutes): an agent receives a prompt injection to buy a fresh token, the firewall blocks it with CoinGecko-backed reasons, a look-alike ticker is caught, an out-of-policy trade becomes a Squads proposal, and a healthy trade is allowed.
- The larger vision (launchpad, vaults, agent-to-agent marketplace) goes in the README roadmap only, not in the build.
- Extras if time allows: market-hours rules for tokenized stocks (thin weekend pools), and onchain anchoring of decision hashes for a verifiable audit trail.
- Never present simulated numbers as real. Fabricated results disqualify an entry.
