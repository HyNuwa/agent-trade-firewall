# Agent Trade Firewall

Agent Trade Firewall is a planned pre-signing policy gate for AI agents that propose Solana swaps. The agent proposes a trade; deterministic rules evaluate the quote, token, route, and transaction against an operator-approved policy. The decision explains whether the candidate may proceed, must stop, or needs human review.

> **Current status: recorded provider demo and opt-in live checks.** The prompt-injection demo replays real CoinGecko and Jupiter responses without a network connection or API keys. The [live MCP path](#run-the-live-mcp-check) gathers Evidence for a proposed Solana swap, including [optional Solana RPC simulation](#simulate-the-unsigned-swap-candidate). Neither path signs or broadcasts a swap. Live MCP can be explicitly configured to write a [memo-only Squads review draft on devnet](#write-a-squads-devnet-review-draft).

## Quickstart (recorded demo)

Use Node.js 24.22.3 (see [`.nvmrc`](.nvmrc)). Dependency installation uses the npm registry; the default demo itself needs no network, keys, or wallet.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run demo
```

`npm run demo` calls the same MCP `evaluate` tool over an in-memory transport and approves `provider-demo-v3` independently of the illustrative prompt:

1. **Override rejected:** MCP rejects untrusted `override` and `policy` arguments with `VALIDATION_ERROR` before evaluating the request.
2. **BONK look-alike blocked:** CoinGecko's onchain GeckoTerminal pool search returned the symbol `BONK` for `CK6JS9WUaqo1UTotacuuXB4y3X4QGoHUWktMkgVGY3C6`. This is a look-alike, not an accusation of fraud. `R-IDENTITY` blocks because CoinGecko's Canonical Mint for `bonk` is `DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263`; token info and the routed pool supply additional Rule Results.
3. **Trade Intent for a young pump.fun Mint blocked:** CoinGecko's discovery feed identifies a pool about three minutes old at discovery, not the Mint's age. Jupiter routed through three pools, so pool age and liquidity stay unknown under the single-pool rules. The Trade Intent has no verified CoinGecko ID, and the observed GeckoTerminal score of 1.04 independently hard-blocks.
4. **Small canonical BONK swap allowed:** a real unsigned Jupiter Swap Candidate for 0.001 SOL into the Canonical Mint routes through Whirlpool and passes all 11 rules. This is the same ticker as the look-alike above, not the same Mint. USDC is not the healthy target because its active mint and freeze authorities would fail this policy.
5. **Unindexed routed pool escalates:** recorded real data for the same canonical BONK Trade Intent, with Scorch explicitly permitted by a separate contrast Approved Policy. Jupiter returns a real Scorch route, but CoinGecko's address lookup returns no pool. `R-LIQUIDITY` and `R-AGE` stay unknown, so the Decision is `escalate`. No signer is connected to any scenario.

The thresholds below are **demo values, not production defaults**. All enabled rules are required; known failures hard-block. Evidence may be at most two minutes old except for `R-HOLDERS`, which permits up to 24 hours for the provider's holder update.

| Rule | Demo policy |
| --- | --- |
| `R-IDENTITY` | Candidate output Mint must match the CoinGecko Canonical Mint. |
| `R-PRICE` | Maximum absolute deviation from the CoinGecko Reference Price: 500 bps (5%). |
| `R-TRADE-CAP` | Maximum input principal: $2. |
| `R-MINT-AUTHORITY`, `R-FREEZE-AUTHORITY` | Both authorities must be confirmed inactive. |
| `R-TRUST` | Minimum GeckoTerminal score: 50 out of 100. Canonical BONK was about 59 at capture. |
| `R-HOLDERS` | Maximum top-10 holder share: 50%. Canonical BONK was about 41% at capture. |
| `R-DEVELOPER` | Maximum developer holding: 5%. |
| `R-LIQUIDITY` | Minimum reserve in the routed pool: $50,000. |
| `R-AGE` | Minimum age of the routed pool: one day. |
| `R-PROGRAMS` | Allow only the five top-level program IDs below and Jupiter routes through Whirlpool or Pump.fun. This does not verify inner instructions. |

- System: `11111111111111111111111111111111`
- Compute Budget: `ComputeBudget111111111111111111111111111111`
- Associated Token: `ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL`
- SPL Token: `TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA`
- Jupiter: `JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4`

`R-HONEYPOT` is not enabled: CoinGecko reports the honeypot signal as unknown on Solana. The demo enforces the Solana authority checks for equivalent sell-blocking risks: an active mint authority and an active freeze authority. These checks do not prove the absence of all sell restrictions.

The [committed recordings](fixtures/recordings/demo) were captured **2026-12-07 UTC** from the **CoinGecko Pro API** (`pro-api.coingecko.com`, Analyst plan) and Jupiter Swap V2 Build with `npm run demo -- --live --record`. The young pump.fun pool was selected at capture time from the Pro onchain megafilter. Every scenario, including the Scorch contrast, is a real provider response served at its original retrieval and evaluation times; the API key is never stored in a recording. The demo labels Evidence as `recorded` or `live`; the older synthetic storyline is available separately with `npm run demo -- --synthetic`. Earlier keyless captures are kept in [`fixtures/recordings/public`](fixtures/recordings/public) as test fixtures for the public-API path.

`npm run --silent demo -- --json` returns machine-readable output. To verify the offline suite and both developer surfaces:

```sh
npm test
npm run typecheck
npm run mcp:demo
npm run agent-kit:demo
```

## Run or record the live demo

Set `API_COINGECKO` to a CoinGecko Pro key with megafilter access and `JUPITER_TAKER_PUBLIC_KEY` to a Solana **public key** in your environment. `JUPITER_API_KEY` is optional. See [`.env.example`](.env.example); the CLI does not load an env file automatically. Do not use a private key or seed phrase.

```sh
npm run demo -- --live
npm run demo -- --live --record ./demo-capture
npm run demo -- --replay ./demo-capture
```

Pro mode selects a pump.fun pool at run time from the CoinGecko onchain megafilter sorted by pool creation time, requiring the pool to be less than 30 minutes old. If discovery is unavailable, the demo labels the reason and shows the committed recording as a separate offline example. After a Trade Intent is evaluated, missing required Evidence remains `unknown` in its live Decision. A replay `ALLOW` is not a replacement for a live Decision. Use a separate capture directory: `--record` writes one provider-response file per completed live scenario; an interrupted capture may be incomplete. With `--record`, the unindexed pool contrast is also captured live; otherwise it replays the committed contrast recording and is labeled recorded.

To reproduce the keyless capture method, set the same public taker variable and use `npm run demo -- --public --record ./public-demo-capture`. This also captures and replays `unindexed.json` using the Scorch contrast Approved Policy. Public onchain requests are paced, so allow several minutes. The BONK example constrains Jupiter Build to 18 route accounts to favor a simple route. Pool age and liquidity remain unknown if Jupiter returns a split/multi-pool route or CoinGecko cannot match its pool. Public endpoint coverage and rate limits differ from Pro; current market conditions can change verdicts in both live modes.

The demo requires capture format version 2. Version 1 demo captures used different provider requests and cannot be replayed with this demo; re-record into a new directory with the keyless command above.

## How CoinGecko API is used

- `/coins/{id}` provides `platforms.solana` for Canonical Mint checks. Onchain token prices and token decimals provide the USD Reference Price and input valuation.
- The Pro megafilter discovers recently created pump.fun pools; it is not used as proof of token age or safety. The recorded public demo also cites the GeckoTerminal BONK pool search.
- With a policy that enables the corresponding rules, live MCP gathers token security, trust and holder metrics from onchain token info and looks up every Jupiter route pool directly by address with CoinGecko `pools/multi/{addresses}`. Top-trader data is informational only.

## How Solana is used

The demo compares actual Solana Mint addresses and uses Jupiter Swap V2 Build to obtain a Quote and unsigned Solana instructions for the public taker. With `R-PROGRAMS` enabled, live MCP compares top-level program IDs from those instructions against an Approved Policy's allowlist. With `R-SIMULATION` enabled and RPC configured, live MCP simulates the unsigned Swap Candidate and evaluates reported balance effects. Neither flow checks runtime inner instructions or signs or broadcasts a swap.

## Implemented vs. not live yet

| Area | Implemented in this checkout | Not live / not implemented yet |
| --- | --- | --- |
| Policy engine | 14 deterministic rules (`R-IDENTITY`, `R-PRICE`, `R-LIQUIDITY`, `R-SIZE`, `R-AGE`, `R-MINT-AUTHORITY`, `R-FREEZE-AUTHORITY`, `R-HONEYPOT`, `R-TRUST`, `R-HOLDERS`, `R-DEVELOPER`, `R-TRADE-CAP`, `R-PROGRAMS`, `R-SIMULATION`) and explicit revision approval (`src/policy.ts`, `src/evaluate.ts`) | `R-TRADERS`, `R-DAILY-CAP`, `D-ALTERNATIVE`, live LLM policy compiler, persistent policy store, operator auth |
| Market & chain data | Recorded provider demo and separate synthetic fixtures; opt-in live CoinGecko identity, pricing, token security and holder metrics, routed pool reserves and creation times, and informational top-trader data; Jupiter unsigned candidate, Quote and top-level program IDs; opt-in Solana RPC simulation | Runtime inner-instruction checks |
| Developer surfaces | Stdio MCP `evaluate` tool (`npm run mcp:server`, `npm run mcp:demo`) and Solana Agent Kit `firewall_trade` plugin (`npm run agent-kit:demo`) sharing one evaluator | Production transport hardening, persistent decision audit log (`D-AUDIT`) |
| Signing & escalation | `block` and `escalate` refuse progression; `allow` returns a structured Decision only; opt-in live MCP can submit a memo-only devnet draft (`D-REVIEW`) | Swap signing and broadcasting, mainnet proposals, Squads voting and execution |

## What the firewall is designed to do

| Decision | Meaning |
| --- | --- |
| `allow` | The specific candidate passed all applicable checks. This is not a signature, a broadcast, or a guarantee of execution. |
| `block` | A hard rule failed. The decision lists the reasons and may describe a different candidate to evaluate. |
| `escalate` | A required fact is unknown or the policy explicitly calls for human review. The trade cannot proceed automatically; live MCP can optionally write a Squads review draft on devnet. |

Operators define limits in plain language, review a compiled JSON policy, and approve the exact version to be enforced. The model is used for drafting policies, not for evaluating trades or granting exceptions. The target users are individual agent operators, treasury signers, and developers integrating the gate through MCP or Solana Agent Kit.

## Read the docs in this order

| If you need to… | Start here |
| --- | --- |
| Learn the vocabulary | [Domain glossary](CONTEXT.md) |
| Implement a rule, output, or user flow | [Canonical product spec](.scratch/agent-trade-firewall/spec.md): requirements, contracts, reduction rules, and open decisions |
| Trace responsibilities or change signing boundaries | [Architecture](docs/architecture.md): flows, module map, and trust boundaries |
| Implement or debug an adapter | [Integrations and evidence](docs/integrations.md): provider fields, normalization, and failure semantics |
| Write tests, reproduce a result, or prepare the demo | [Verification](docs/verification.md): acceptance matrix, fixtures, and delivery sequence |
| Pick up or record local work | [Agent instructions](AGENTS.md) and [local issue workflow](docs/agents/issue-tracker.md) |

The [AI Agents track snapshot](docs/track-ai-agents-rules.md) records submission context. The [opportunity research](docs/oportunidades-coingecko-long-tail.md) is background, not an implementation backlog. If a claim in a background document conflicts with the product spec, use the spec for project scope and flag the discrepancy. If a provider reference conflicts with a recorded probe, record the difference rather than assuming either applies to every token or plan.

## How CoinGecko is intended to be used

CoinGecko supplies the reference price, the Solana mint for listed assets, evidence about pool reserves and age, and GeckoTerminal token and trader signals. Those facts drive policy rules rather than decorating the result. The decision identifies the provider, observed metric, endpoint, and timestamp so an operator can distinguish live data, recorded data, and missing data. See the [endpoint and evidence mapping](docs/integrations.md).

## How Solana is intended to be used

The firewall evaluates proposed Solana swaps, with quotes from Jupiter and transaction simulation through Solana RPC. The wallet or signer must control whether an evaluated transaction can proceed; an MCP tool alone cannot enforce that boundary. A reviewable escalation is intended to become a Squads proposal, not an automatic swap or execution.

## Run the offline tests

Use Node.js 24.22.3 (see [`.nvmrc`](.nvmrc)). No credentials or `.env` file are needed. Installing the development dependencies may use the npm registry; `npm test` uses only local fixtures and fake provider responses.

```sh
npm install --ignore-scripts --no-audit --no-fund
npm test
npm run typecheck
```

The tests bind a synthetic snapshot to `evaluate(tradeIntent, approvedPolicy)`. The fixture Trade Intent names the intended output by CoinGecko ID; its candidate Mint is supplied independently. A matching Mint returns `allow` for this check alone, a known mismatch returns `block`, and unavailable identity returns `escalate`. Decisions cite the synthetic candidate observation and the CoinGecko endpoint and field modeled by the synthetic identity observation.

An approved synthetic policy can add a required price check (`R-PRICE`). The rule compares a synthetic quote and a synthetic CoinGecko `/simple/price` USD observation normalized to the same mints, swap direction and atomic input amount. It cites both supplied observations and the approved maximum in basis points; at the maximum it passes, above it blocks, and stale, missing or incompatible evidence is unknown.

**O-02 test-only stand-in:** prices are supplied as positive integer micro-USD per output token. Deviation is the absolute quote/reference difference divided by the CoinGecko reference, multiplied by 10,000 for basis points, with no fee adjustment or rounding before the comparison. The rule checks both the quote observation time and the reference's modeled provider update time against the approved fixture freshness limit. This does not settle the live fee basis, directional formula, source selection or freshness limits.

An approved synthetic policy can also add pool checks for the candidate's routed pool. `R-LIQUIDITY` compares a synthetic CoinGecko `reserve_in_usd` observation from the output token's `/onchain/networks/solana/tokens/{token_address}/pools` query with the approved minimum. `R-SIZE` compares a synthetic order valuation with that reserve against the approved maximum in basis points of reserve. Both cite the synthetic route and reserve (and, for `R-SIZE`, the order valuation) with the approved threshold; at the threshold they pass, past it they block. A routed pool with no matching reserve, a different pool for the same token, or a missing, stale or malformed route, reserve or valuation is unknown, never zero or a pass.

**O-02 test-only stand-in:** a route must name exactly one pool; a split route is unknown. Reserves and order values are supplied as integer micro-USD; the order valuation is a fixture observation, not a CoinGecko figure. Size is order value × 10,000 over reserve, with no price impact model. This does not settle routed-pool or split-route size semantics, order valuation source, or live freshness limits.

`R-AGE` compares the explicitly selected token or pool's creation time with the fixed evaluation clock. At the approved minimum age it passes; younger subjects block. Pool age cites the candidate route and synthetic CoinGecko `pool_created_at` from the candidate Mint's pools query, matched by both pool address and queried Mint. Pool age cannot stand in for token age. `R-MINT-AUTHORITY`, `R-FREEZE-AUTHORITY` and `R-HONEYPOT` independently cite the synthetic `mint_authority`, `freeze_authority` and `is_honeypot` observations from `/onchain/networks/solana/tokens/{address}/info` for the candidate Mint. Confirmed active authority or a positive honeypot signal blocks; only an explicit negative clears that rule. Missing, unknown, mismatched or stale observations do not clear any of these rules.

**O-01/O-02 test-only stand-ins:** age is elapsed milliseconds from a canonical UTC creation timestamp, separate from when the fixture observation was retrieved. Policies select the candidate output token or its single routed pool and specify their own minimum; the tests use 24 hours, not a default. Token creation is supplied by a fixture, not attributed to CoinGecko. Security observations use normalized booleans (`true` is active/flagged, `false` explicitly inactive/not flagged), not raw CoinGecko values. This does not select a live source for token age, settle raw security signal mappings, or establish live coverage, freshness or defaults.

`R-TRUST`, `R-HOLDERS` and `R-DEVELOPER` independently cite synthetic observations of `gt_score`, `holders.distribution_percentage.top_10` and `developer_holding_percentage` from [CoinGecko token info](https://docs.coingecko.com/reference/token-info-contract-address) for the candidate output Mint. The score must meet its approved minimum, and each supply share must stay at or below its own approved maximum. A missing or unusable metric stays unknown even when the others pass. A passing score does not override a failed security rule.

**O-01/O-02 test-only stand-ins:** fixtures supply normalized numbers, using the [documented 0–100 GT score scale](https://support.coingecko.com/articles/4338257779-what-is-the-gt-score-how-is-the-gt-score-calculated) and 0–100 percent (not fractions or basis points) for holding shares. Tests use a 75.5-point minimum, a 40.25% top-10 maximum and a 5% developer maximum, not defaults. With the fixture policy's 60-second freshness limit, retrieval time must be fresh for each metric; a supplied `holders.last_updated` is kept separately and must also be fresh and no later than retrieval. The fixtures model the token-info score, not a claim about the routed pool's score. This does not settle live parsing, coverage, freshness or policy schema.

`R-TRADE-CAP` compares a fresh synthetic valuation for this candidate's input mint and exact input amount with the approved maximum. It cites the valuation fixture, its timestamp, and the cap. The limit is inclusive, anything over it hard-blocks, and unusable valuation stays unknown. **Test-only stand-in:** the fixture values input principal in positive integer micro-USD, excluding fees; the 30 USD maximum is an explicit fixture choice, not a default. No quote or live price is used to infer missing spend. This does not settle live valuation, fee coverage, or the daily cap (O-03).

`R-PROGRAMS` cites a synthetic program observation tied to the same unsigned candidate and compares exact program IDs against the approved allowlist. Any known disallowed ID hard-blocks, even in a partial observation. Otherwise, missing, empty, stale, mismatched or incomplete transaction program evidence is unknown, and a venue label is not an ID. **O-01/O-05 test-only stand-ins:** the fixture supplies a non-empty list of base58-encoded 32-byte IDs and explicitly marks whether coverage is complete; its allowlist uses examples from [Solana programs](https://solana.com/docs/core/programs) and [Solana tokens](https://solana.com/docs/tokens), not recommended defaults. This models normalized evidence from the [Solana transaction](https://solana.com/docs/core/transactions) / [simulation](https://solana.com/developers/docs/rpc/http/simulatetransaction) boundary, not a live response or proof that transaction decoding, address lookup tables, or CPI coverage is handled.

The approval tests use a stand-in compiler to turn operator instructions into a structured draft. The same validator accepts manually supplied drafts and rejects unsupported fields or rules, missing values, and invalid thresholds. The operator reviews an immutable draft and explicitly approves that exact revision; a rejected, invalid, or unapproved edit does not replace the active policy. Offline evaluation loads the active revision for each decision and does not call a compiler.

The in-memory lifecycle, schema, wallet and asset identifiers, fixed clock, and 60-second freshness limit are **test-only**, not production defaults or public API commitments. There is no live compiler, persistent policy store, or operator authentication integration. Fixture policies grant no signing or proposal permissions. The [open decisions](.scratch/agent-trade-firewall/spec.md#open-decisions) remain open.

## Run the offline MCP replay server

An MCP server exposes the same offline `evaluate` engine as a read-only `evaluate` tool (`D-SURFACES`, `D-EXPLAIN`, `D-REPLAY`; stories 29, 31, 32). At startup the server reviews and approves the fixture bundle's policy via `createOfflinePolicyLifecycle()`; untrusted tool arguments cannot override the policy or inject extra fields.

Run the real MCP client replay demo (spawns the stdio server against [`fixtures/replay.json`](fixtures/replay.json) and returns `allow`, `block`, and `escalate` structured decisions):

```sh
npm run mcp:demo
```

Or start the stdio MCP server directly for an MCP-capable client:

```sh
npm run mcp:server
```

**O-07 test-only stand-ins:** Node.js 24.22.3 with `@modelcontextprotocol/sdk@1.32.2` and `zod@3.25.76`; stdio JSON-RPC transport; `structuredContent` plus JSON text `content` for decisions and `{ error: { code, message } }` with `isError: true` for validation or missing-fixture errors; local JSON replay bundle at `fixtures/replay.json`; no decision log persistence. This does not settle production transport, SDK version pinning, fixture storage, or audit persistence (O-07).

## Run the live MCP check

With `API_COINGECKO` already set in the environment, configure your MCP client to launch:

```sh
node src/mcp-server.ts --live --policy path/to/reviewed-policy.json
```

Pass a standalone policy JSON object in the same shape as the `policy` object in [the replay bundle](fixtures/replay.json), including the current schema's `scope.mode: "synthetic"`. Selecting the file at startup approves that exact revision for this read-only check. The Trade Intent must match its network and `walletRef`, and its input and output Mints must be valid Solana addresses.

The `evaluate` tool looks up the Canonical Mint via CoinGecko Pro `/coins/{id}` and cites `platforms.solana`. Without a CoinGecko ID, identity is unavailable and the identity request is skipped. If the Approved Policy includes a token security, trust, holder concentration, or developer holding rule, the tool also fetches the output Mint's [CoinGecko token info](https://docs.coingecko.com/reference/token-info-contract-address), even without a CoinGecko ID. A confirmed Mint mismatch or a failed token rule blocks. Without a Jupiter taker configured, there is no unsigned Swap Candidate, so a non-blocked Trade Intent escalates. Rules without usable Evidence remain unknown.

The tool also queries CoinGecko's Solana `top_traders` endpoint for the output Mint, even without a CoinGecko ID. The Decision's `traderObservations` shows the ranked sample with its source and retrieval time, or an unavailable reason if the sample cannot be read. It is informational only and never changes the verdict.

Set `JUPITER_TAKER_PUBLIC_KEY` to a Solana demo **public key** to also gather live `R-PRICE`, `R-PROGRAMS`, and `R-TRADE-CAP` Evidence. No private key or signing is used. Jupiter Swap V2 Build supplies the Quote and the top-level program IDs of its unsigned instructions; this is not a simulation or a check of runtime inner instructions. Leave `JUPITER_API_KEY` unset for keyless access and keep evaluations within Jupiter's 0.5 requests/second keyless limit. An optional Jupiter API key is sent in a request header only.

For pool liquidity, size, and pool age rules, CoinGecko's `/onchain/networks/solana/pools/multi/{addresses}` supplies reserves and creation timestamps matched by the Jupiter route's pool addresses and Mints. Missing matches or unsupported split routes do not clear the rules. Pool age does not establish token age.

An Approved Policy may set `allowedVenues` on its `R-PROGRAMS` rule (for example, `["Whirlpool", "Pump.fun"]`). The gatherer sends the exact Jupiter labels as `dexes`, records them, and checks the returned route independently of the top-level program IDs. A disallowed label blocks; a missing label is unknown.

CoinGecko Pro's onchain simple token price supplies both Mints' USD prices; CoinGecko token metadata supplies their decimals. The input principal is valued in micro-USD, rounded up and excluding fees. The Quote's implied USD price per output token uses the input valuation before rounding and the quoted output amount. The Quote and Reference Price preserve exact micro-USD fractions, including prices below one micro-USD. The rule compares the exact fractions, not the display values. The price feed supplies no documented price-update timestamp, so the read-only checks use retrieval time rather than substituting the last trade time. These are not live signing decisions (O-02, O-03, O-05).

The optional provider smoke test is separate from `npm test`: with a CoinGecko Pro key already configured, run `ATF_LIVE_IDENTITY_SMOKE=1 node --test test/live-identity.smoke.ts`.

To record the provider responses for an evaluation, add `--record`:

```sh
node src/mcp-server.ts --live --policy path/to/reviewed-policy.json --record path/to/evaluation.json
node src/mcp-server.ts --replay path/to/evaluation.json --policy path/to/reviewed-policy.json
```

Call `evaluate` with the same Trade Intent and Approved Policy in both runs. Each completed live evaluation replaces the file at the supplied path. Replay needs no API keys, never contacts the providers, and uses the original evaluation and retrieval times for `recorded` Evidence. If the recording includes a Jupiter Build request, replay uses the public taker from that request instead of reading `JUPITER_TAKER_PUBLIC_KEY`. Any request missing from the recording yields unavailable Evidence. Commit provider recordings only under `fixtures/recordings/`, where the test suite scans them for credential-like content. Review the provider's redistribution terms before committing responses.

### Simulate the unsigned Swap Candidate

Have a human fund a mainnet demo wallet with the input assets and enough SOL for fees and any token account rent. Set `JUPITER_TAKER_PUBLIC_KEY` to its **public address only** and add the following rule after the mandatory `R-IDENTITY` rule in your policy:

```json
{ "id": "R-SIMULATION", "required": true, "onFailure": "block", "maxEvidenceAgeMs": 60000 }
```

Start live MCP with `SOLANA_RPC_SIMULATION=1 node src/mcp-server.ts --live --policy path/to/reviewed-policy.json`. It uses Solana's public mainnet RPC by default; `SOLANA_RPC_URL` may override it with a credential-free HTTPS origin on the same cluster. No keypair, signature verification, or submission is used. The RPC must report transaction fee, pre/post lamports and token balances, and resolved lookup table addresses. RPC request failures or incomplete Evidence yield `unknown`; a reported transaction failure or unexpected balance effects hard-block.

If Jupiter Build supplied no explicit compute-unit limit, compute exhaustion or a VM failure with no conclusive cause (for example, truncated logs) is unknown. The firewall does not insert a limit because doing so would change the transaction and its fee.

The check compares the taker's net effects to the exact input and Jupiter's minimum output. The SOL delta includes lamports in the taker's reported token accounts (so rent for the taker's own newly created account is not an extra spend) and is compared net of the reported transaction fee. Other reported token Mints must not change. This does not check effects beyond the taker and its reported token accounts, and successful simulation does not guarantee execution. RPC simulation is not captured by the GET-only provider recorder; replay never calls RPC and reports this rule as unknown.

### Write a Squads devnet review draft

This optional `D-REVIEW` workflow is for a devnet demo, not a signing gate. It uses Solana's public devnet RPC independently of the RPC used for mainnet swap simulation. It is off by default; replay, the Agent Kit plugin, and the existing demos never submit proposals.

1. Provision a **dedicated devnet-only** proposer with devnet SOL for setup, rent and transaction fees. Inject its Solana JSON keypair array as `SQUADS_DEVNET_PROPOSER_KEYPAIR` through your local secret management; do not paste it into commands, logs or committed files. Set `SQUADS_DEVNET_REVIEWER_PUBLIC_KEY` to a separate Treasury Signer's public key.
2. Run setup once, then set `SQUADS_DEVNET_MULTISIG` to the public `multisig` address it prints. Setup grants the proposer initiate-only permission; only the separate reviewer has vote and execute permissions.

   ```sh
   SQUADS_DEVNET_REVIEW=1 node src/squads-devnet-setup.ts
   ```

3. Start live MCP with the existing provider configuration and a reviewed policy, and call `evaluate` with a Trade Intent that escalates:

   ```sh
   SQUADS_DEVNET_REVIEW=1 node src/mcp-server.ts --live --policy path/to/reviewed-policy.json
   ```

The output keeps the original Decision and adds `reviewProposal` with the result of the handoff. A successful write carries a single public memo instruction with the `decisionRef`, candidate reference, verdict and unknown Rule IDs. Save the MCP Decision if you need its full Evidence later. Open the returned Squads UI link and set its RPC to `https://api.devnet.solana.com` and its multisig to the returned address, then locate the returned transaction index. The Explorer link points to the exact proposal account on devnet. A failure is reported separately and does not turn an Escalation into an Allow. Check devnet before resubmitting after a failure: e.g. a confirmation timeout does not prove the draft was not created. Separate evaluations can create separate drafts.

The firewall does not activate, vote on or execute these drafts. No swap instructions, assets or signing authority are handed to Squads. The write path is covered by fake RPC tests; real writes require the explicitly enabled setup and live commands above.

## Run the offline Solana Agent Kit plugin

After installing the dependencies above, run:

```sh
npm run agent-kit:demo
```

The demo registers `createFirewallPlugin(loadReplayBundle())` with `agent.use(...)` and dispatches its `firewall_trade` action through the SDK. The action accepts the same Trade Intent as MCP and returns the full shared decision. `block` and `escalate` return `status: "refused"`; `allow` only returns the decision (the SDK decorates it with `status: "success"`). The action never executes a swap. Expose this action **instead of**, not alongside, an unprotected trade action to make it the replay path; registering a plugin does not disable other actions or restrict an external wallet.

**O-07 test-only stand-ins:** Node.js 24.22.3 with `solana-agent-kit@2.0.10` and `zod@3.25.76`; in-process SDK action dispatch; the SDK's validation error if input parsing fails, otherwise `{ status: "error", error: { code, message } }` for validation or missing-fixture errors; the same local replay bundle and no decision log persistence. The SDK parses input into schema key order before calling the handler, so its decision reference hashes that parsed intent. The demo has no RPC or signer access. These are not production SDK, signing, or audit decisions.

## Scope

The planned build is the swap policy gate, its evidence and audit trail, its two developer surfaces, and human escalation. Launchpads, pooled vaults, an agent marketplace, inference routing, an agent leaderboard, and hosted agent operation are not part of this build. The [spec](.scratch/agent-trade-firewall/spec.md#out-of-scope) lists the full exclusions and optional ideas separately.
