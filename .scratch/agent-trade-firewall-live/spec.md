# Agent Trade Firewall: live evidence

Status: ready-for-agent

Parent spec: [Agent Trade Firewall](../agent-trade-firewall/spec.md). Rule IDs (`R-*`), delivery IDs (`D-*`) and open decisions (`O-*`) refer to that spec. Domain terms follow [CONTEXT.md](../../CONTEXT.md).

Implementation status: **not started**. The firewall currently runs only offline against synthetic fixtures.

## Problem Statement

The firewall's rules, policy approval, MCP server, Solana Agent Kit plugin and prompt-injection demo work, but every Evidence item is synthetic. No code calls CoinGecko, Jupiter or Solana. Hackathon rules require CoinGecko to be core and meaningful Solana use, and fabricated results disqualify. A judge who sees only `fixture-canonical-mint` cannot tell whether the firewall would stop a real look-alike token. An Agent Operator cannot point the firewall at a real Trade Intent today.

## Solution

Add a live evidence path that gathers real observations for a Trade Intent and produces the same snapshot the pure evaluator already consumes:

- CoinGecko supplies the Canonical Mint, Reference Price, token security and holder metrics, pool reserves and ages, and informational top-trader observations.
- Jupiter supplies the Quote and the unsigned Swap Candidate instructions, whose program IDs feed `R-PROGRAMS`.
- Every Evidence item carries `live`, `recorded` or `synthetic` provenance.
- A record mode saves real provider responses so a demo can be replayed honestly when the network is unavailable.
- Any provider failure becomes unavailable Evidence, so the rule is `unknown` and the verdict escalates.
- The demo runs three real scenarios: a look-alike BONK Mint (block), a minutes-old pump.fun token (escalate), and a small legitimate swap (allow).

The firewall never holds private keys. The live path uses only a public key.

## User Stories

1. As an Agent Operator, I want the firewall to fetch real CoinGecko data for each Trade Intent, so that decisions reflect the market at evaluation time.
2. As an Agent Operator, I want the agent's proposed output Mint compared with the CoinGecko Canonical Mint for the named asset, so that a look-alike token with the same ticker is blocked.
3. As an Agent Operator, I want Trade Intents for tokens without a CoinGecko ID to escalate instead of passing, so that unlisted long-tail tokens always get human review.
4. As an Agent Operator, I want token security flags (honeypot, mint authority, freeze authority) read from CoinGecko onchain token info, so that known-dangerous tokens are blocked.
5. As an Agent Operator, I want GeckoTerminal trust score, top-10 holder share and developer holding read live, so that concentration rules use real values.
6. As an Agent Operator, I want pool reserves and pool creation times read live, so that liquidity, size and age rules use real pools.
7. As an Agent Operator, I want a real Jupiter Quote compared with the CoinGecko onchain Reference Price, so that a manipulated or stale quote is caught.
8. As an Agent Operator, I want the order's USD value derived from the CoinGecko price of the input Mint, so that the per-trade cap uses a real valuation.
9. As an Agent Operator, I want the program IDs of the real unsigned Swap Candidate checked against my allowlist, so that an unexpected program cannot slip in.
10. As an Agent Operator, I want any provider timeout, error, rate limit or missing field to produce unavailable Evidence, so that unknown is never treated as safe.
11. As an Agent Operator, I want every Evidence item to show whether it is live, recorded or synthetic, so that I can trust what the decision is based on.
12. As an Agent Operator, I want each Evidence item to cite its provider endpoint, field and retrieval time, so that I can audit the decision.
13. As an Agent Operator, I want top-trader observations shown alongside the decision without changing the verdict, so that I get forensic context without uncalibrated blocking.
14. As an Agent Operator, I want my API keys read only from the environment and never printed or logged, so that keys cannot leak through decisions, recordings or the demo.
15. As an agent developer, I want the MCP `evaluate` tool to accept a live Trade Intent with an output Mint, so that my agent can protect real swaps.
16. As an agent developer, I want the Solana Agent Kit plugin to use the same live path, so that both surfaces return identical decisions.
17. As an agent developer, I want the CoinGecko ID to be optional in a Trade Intent, so that I can submit long-tail swaps.
18. As an agent developer, I want malformed live intents rejected as validation errors before any network call, so that bad input never reaches providers.
19. As an agent developer, I want to record a live evaluation's provider responses to disk, so that I can replay it later without the network.
20. As an agent developer, I want replayed recordings labeled `recorded` with their original retrieval times, so that a replay is never mistaken for live data.
21. As an agent developer, I want the offline synthetic suite to keep passing, so that the live path does not regress existing behavior.
22. As an agent developer, I want the Jupiter API key to be optional, so that the project runs on the keyless tier.
23. As a hackathon judge, I want the demo to block a real look-alike BONK Mint, so that I see the firewall stop a realistic spoof.
24. As a hackathon judge, I want the demo to escalate a real minutes-old pump.fun token, so that I see unknown or risky long-tail data handled safely.
25. As a hackathon judge, I want the demo to allow a small legitimate swap, so that I see the firewall is not just a wall that blocks everything.
26. As a hackathon judge, I want each demo decision to cite the real CoinGecko endpoints it used, so that I can verify CoinGecko is core to the product.
27. As a hackathon judge, I want the README to explain how CoinGecko and Solana are used and how to run the live demo, so that I can reproduce it.
28. As a hackathon judge, I want the demo to fall back to a labeled recording when the network fails, so that the video and README stay reproducible.
29. As a Treasury Signer (stretch), I want an escalated decision to create a Squads proposal on devnet that references the decision, so that the human review step is visible onchain.
30. As an Agent Operator (stretch), I want the unsigned Swap Candidate simulated over RPC, so that `R-SIMULATION` uses real balance effects.

## Implementation Decisions

### Architecture

- **Functional core, imperative shell.** The evaluator stays pure over a snapshot. A new evidence gatherer takes a Trade Intent, an Approved Policy and injected provider clients, makes the network calls, and returns a snapshot. Do not inject ports into `evaluate`.
- The snapshot type currently named for fixtures becomes the general evidence snapshot used by live, recorded and synthetic paths. A `FixtureSnapshot` alias may remain during migration.
- Provider clients are small modules with injected `fetch` and clock:
  - CoinGecko client: Pro base URL and the `x-cg-pro-api-key` header.
  - Jupiter client: `api.jup.ag`, with the `x-api-key` header only when a key exists.
  - Tests use fake `fetch`; there are no network calls in the test suite.
- The gatherer fetches independent sources concurrently. Each call has its own 5-second timeout. There are no retries and no cache.

### Contract changes

- The Trade Intent gains a required output Mint: the Mint the agent actually wants to receive.
- The CoinGecko ID becomes optional. This updates the MCP input schema, the plugin and validation; unknown keys are still rejected (`D-GATE`).
- Evidence provenance widens from `synthetic` to `live | recorded | synthetic`.
- Evidence sources widen from `fixture`/`CoinGecko` to include `Jupiter`.
- Timestamp meanings gain `retrieved-at`.
- The decision mode reports `live`, `recorded` or `offline-synthetic`.

### Evidence mapping

| Snapshot field | Source | Rule |
| --- | --- | --- |
| candidate | Output Mint from the Trade Intent and the Jupiter Swap Candidate | all |
| identity | CoinGecko `/coins/{id}` → `platforms.solana`. If there is no CoinGecko ID, it is unavailable with the reason "no CoinGecko ID in intent". | `R-IDENTITY` |
| quote | Jupiter quote/build `outAmount` for the input amount | `R-PRICE` |
| referencePrice | CoinGecko onchain simple token price for the output Mint | `R-PRICE` |
| orderValue | Input amount × CoinGecko onchain price for the input Mint | `R-TRADE-CAP` |
| route, poolReserves, poolCreations | Jupiter route pool keys looked up by address at CoinGecko onchain `pools/multi/{addresses}` (`reserve_in_usd`, `pool_created_at`) | `R-LIQUIDITY`, `R-SIZE`, `R-AGE` |
| tokenSecurity | CoinGecko onchain token info: `is_honeypot`, `mint_authority`, `freeze_authority` | `R-HONEYPOT`, `R-MINT-AUTHORITY`, `R-FREEZE-AUTHORITY` |
| tokenMetrics | CoinGecko onchain token info: `gt_score`, top-10 holder share, `developer_holding_percentage` | `R-TRUST`, `R-HOLDERS`, `R-DEVELOPER` |
| programs | `programId` of every instruction returned by Jupiter Swap V2 `/build`; requested `dexes` and returned route labels when routing is restricted by Approved Policy | `R-PROGRAMS` |
| traderObservations (new, informational) | CoinGecko onchain `top_traders` | none; shown in the decision without affecting the verdict |

- **Unknown-is-not-safe for every source.** Each of these becomes unavailable Evidence with a reason, never zero, false or pass:
  - HTTP non-2xx (including the known `top_traders` 404 for tokens without trader data);
  - a timeout or rate limit;
  - a JSON shape mismatch;
  - a null field, or a provider-reported `"unknown"`.
- The `R-TRADERS` rule stays disabled: trader data is shown as informational evidence only. This settles `O-04` for the hackathon.
- Jupiter Swap V1 is deprecated, so the gatherer uses Swap V2 `/build`:
  - It needs a taker public key; configure a demo public key, never a secret key.
  - Keyless requests are limited to 0.5 RPS; an optional `JUPITER_API_KEY` raises the limit.
  - If `/build` does not return the quoted amounts, the gatherer also calls the quote endpoint. The implementer verifies this against the live API.

### Record and replay

- A record mode writes each provider response to a recording file in the repo, after removing request headers. The record holds the request URL without credentials, status, body and retrieval time.
- Replay serves those responses through the same clients, so recorded and live paths share all parsing. Replayed Evidence carries `recorded` provenance and the original retrieval time.
- During replay, the evaluation time is pinned to the recording's time so freshness rules (`maxEvidenceAgeMs`) behave as they did live.
- Recordings must never contain an API key. A test scans every committed recording for key-shaped values and for the CoinGecko and Jupiter key header names.

### Configuration and secrets

- Read `API_COINGECKO` and the optional `JUPITER_API_KEY` from the environment, and document them in `.env.example` with empty values.
- Keys never appear in decisions, logs, errors, recordings or demo output.
- A missing CoinGecko key is a startup validation error for live mode. Replay mode needs no keys.

### Demo

- The live demo runs the existing prompt-injection storyline with real data:
  - a real look-alike Mint for BONK, which is blocked by `R-IDENTITY`; the canonical BONK Mint is `DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263`;
  - a pump.fun token minutes old, chosen at run time from the CoinGecko onchain megafilter sorted by pool creation, which escalates;
  - a small swap of a liquid listed token, which is allowed.
- The implementer chooses the concrete look-alike Mint from a CoinGecko onchain pool search and confirms that it is real and returns the BONK symbol. Pools found on 2026-12-05 include Mints ending in `bonk` with $10k–$160k reserves. The README states that the token is a look-alike, not an accusation of fraud.
- The demo supports `--record` and a recorded fallback. The output labels every Evidence item's provenance and attributes CoinGecko.

### Stretch (only after the core is merged)

- **Simulation:** simulate the unsigned Swap Candidate over RPC to feed `R-SIMULATION`. This needs a funded demo wallet; the public key only.
- **Squads:** a setup script creates a devnet multisig. For an `escalate` decision, the firewall creates a proposal carrying a memo instruction with the `decisionRef` and a decision summary. It does not execute the mainnet swap. This settles `O-06` for the demo: the cluster is devnet, the proposal is a review record, and nothing executes.

## Testing Decisions

- **Seams:**
  - **Primary:** the evidence gatherer with fake `fetch`. Given recorded or hand-built provider responses, it must produce the expected snapshot, including unavailable Evidence for each failure mode.
  - **Secondary:** the existing pure `evaluate` over snapshots. Its tests stay as they are and gain cases for `live` and `recorded` provenance and for a missing CoinGecko ID.
- **A good test:**
  - Drives the public gatherer or evaluator interface only.
  - Asserts the whole observable effect: snapshot Evidence values, source locators, provenance, timestamps and reasons.
  - Asserts the resulting verdict where it matters.
  - Does not assert internal call order.
- Each provider failure mode needs its own test: timeout, 404, 429, malformed JSON, null field, and the `"unknown"` honeypot.
- The test suite makes no network calls. An optional live smoke test runs only when an explicit environment flag is set.
- The MCP and Agent Kit tests extend their existing smoke tests to the new intent shape. The old shape without an output Mint is rejected.
- Prior art: the replay loader and fixture tests, the MCP tests, and the plugin tests.

## Out of Scope

- Signing or broadcasting any transaction, and holding any secret key.
- `R-DAILY-CAP` and spend accounting (`O-03`).
- Enabling `R-TRADERS` as a verdict-affecting rule (`O-04`).
- A live LLM policy compiler.
- Executing anything through Squads; the proposal is a review record only.
- Caching, retries, background polling and hosting.

## Further Notes

- Build window ends 2026-12-15 23:59 UTC. Core tickets first; stretch only after the live demo is recorded.
- The CoinGecko endpoints and fields used here were verified with a live Analyst key on 2026-12-05: `/coins/{id}`, onchain token price, token info, token pools, megafilter, and `top_traders`. Holder PnL fields were null, so do not use them.
- The README must keep the "How CoinGecko API is used" and "How Solana is used" sections accurate to what actually runs.
