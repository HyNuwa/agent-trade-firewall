# Spec: Agent Trade Firewall

Status: ready-for-agent

Implementation status: **offline policy approval and identity evaluation**. See the [README](../../README.md#run-the-offline-tests) for observed scope and test commands. The tracker status does not mean the full application runs, all design decisions are settled, or real signing is authorized.

Hackathon context: Long Tail (CoinGecko API x Superteam), **AI Agents** track. The original spec recorded a build window of 1–15 Dec 2026, closing at 23:59 UTC; see the repository's [track snapshot](../../docs/track-ai-agents-rules.md) for submission context. This spec owns intended behavior; the [architecture](../../docs/architecture.md) explains responsibilities and the [verification guide](../../docs/verification.md) maps requirements to proof.

## Problem Statement

Autonomous agents are being handed Solana wallets and told to trade. Before signing, nothing checks whether the trade makes sense. An agent can be talked into a bad swap by a prompt injection ("buy this token now, it's urgent"), by a ticker that resolves to a look-alike mint, by a pool with $800 of liquidity, or by a quote far away from the real market price. Today the only defenses are rules hard-coded per bot, or a plain "price check" that looks at one number. When a token is too new to have data, most checks quietly pass it.

The people who suffer from this are the operators who give an agent capital: individual builders running a trading agent, and teams or DAOs that let an agent touch a treasury. They want to delegate, but they need hard limits that a language model cannot argue its way around, and they need to see *why* a trade was stopped.

## Solution

A pre-signing firewall that sits between an agent and its wallet. Every trade intent goes through it before anything is signed. The firewall evaluates the trade against the operator's policy using live CoinGecko market and onchain data, and returns one of three decisions:

- **Allow**: the candidate passes every applicable rule with sufficient evidence.
- **Block**: a hard rule fails. The firewall gives the reasons and, when possible, a safer alternative to evaluate separately.
- **Escalate**: the approved policy calls for human review or a required observation is unknown. The firewall withholds automatic signing and drafts a Squads proposal when there is enough verified candidate information to do so safely.

Each CoinGecko-backed reason cites the observed figure, endpoint, and timestamp. Other reasons identify their real source, such as the quote, chain simulation, approved policy, or spend state. Unknown data is never treated as safe.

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

## Evaluation contract

The planned runtime is TypeScript on Node.js with a single public policy evaluation seam, `evaluate(tradeIntent, approvedPolicy)`. The following describes required information and outcomes, not finalized TypeScript types, JSON property names, or MCP tool names.

| Artifact | Required information |
| --- | --- |
| Trade Intent | Solana context, input and output asset identity, amount and unit, and the protected wallet context. If a listed asset is intended, preserve its expected identity independently of the candidate mint. |
| Approved Policy | Schema version, exact approved revision, scope, explicit thresholds and units, applicable rules and their review behavior. The protected workflow loads it independently of agent prose. |
| Swap Candidate | Quote, quoted quantities and units, route identity, and the unsigned transaction considered for signing. A quote can be collected first, but the full allow path requires checking the actual candidate. |
| Rule Result | Stable rule ID, `pass`, `fail`, or `unknown`, a readable explanation, and observations or a reason that evidence is missing. A failed result distinguishes hard restriction from reviewable failure. |
| Evidence | Subject identity, source/provider, observation (value and unit if known), source locator, timestamp with its meaning, and live/replay provenance. Derived figures cite their input observations. |
| Decision | Stable decision reference, applicable policy revision and candidate reference, verdict, all applicable Rule Results, and a separate optional Safer Alternative. Side-effect status is not the verdict. |

Invalid requests and invalid or missing approved policies are validation errors, not successful decisions, and cannot reach signing. Once the request and policy are valid, missing provider facts must remain visible in the decision. Inapplicable rules are not disguised as passes; for example, when an explicitly identified mint is confirmed unlisted and no listed asset is expected, failure to find a canonical listed mint is not evidence of impersonation. If the approved rule requires verification but it is unclear whether the asset is listed, the rule is unknown.

### Verdict reduction

Evaluate all applicable rules when their inputs are available. Retain known failures and report dependent rules whose inputs are unavailable; a failure is not an excuse to discard unrelated evidence.

| Condition | Verdict | Automatic progression |
| --- | --- | --- |
| At least one hard failure, even if other rules are unknown or reviewable | `block` | No |
| No hard failure; at least one required result is unknown or policy directs review of a failed rule | `escalate` | No |
| Every applicable rule passes with valid evidence | `allow` | Eligible only for the exact evaluated, still-valid candidate through the protected signer |

An unavailable source is not a replacement for an approved exception. Stale, missing, malformed, null, and provider-reported unknown observations cannot make a required rule pass. Do not replace missing values with zero or false. An explicit and applicable value of zero is a real measurement and must be validated according to its unit and metric.

## Rule catalog

Stable IDs below identify requirements and tests. They do not freeze the wire format. Unless an approved policy defines different semantics, a value equal to a stated inclusive minimum or maximum passes that comparison. This does not make the whole decision pass.

| Rule ID | Requirement | Failure or unknown behavior | Stories |
| --- | --- | --- | --- |
| `R-PRICE` | Compare the quote with a CoinGecko reference for the same mints, direction, comparable amounts, and currency; apply the approved maximum deviation. Include the inputs behind the deviation. | Fail when the gap exceeds the approved limit. Missing, stale, non-comparable, or unusable reference or quote evidence is unknown. Fee basis and directional formula are open. | 2–3 |
| `R-IDENTITY` | Validate the candidate mint. If the intent names a listed asset, compare against that asset's CoinGecko Solana mint; do not use the mint's own claimed symbol as the expected identity. | A confirmed mismatch hard-blocks. Unresolved identity cannot pass a required identity check. | 4–5 |
| `R-SIZE` | Compare order size with the measured liquidity of the actual routed pool or pools using a common unit. Keep the measure separate from the absolute minimum reserve. | Fail outside the approved relative limit; unknown if candidate pools or amounts cannot be matched. Do not substitute an unrelated liquid pool. | 6 |
| `R-LIQUIDITY` | Check the approved minimum reserve against the candidate's applicable pools. | Known reserve below an enforced minimum fails. Missing reserve or unresolved pool identity is unknown. | 7 |
| `R-AGE` | Check the approved minimum age for the explicitly configured subject (token or pool) using a deterministic evaluation time and the relevant creation timestamp. | A too-young subject fails. No creation time for that subject is unknown; pool creation is not token creation. | 8 |
| `R-MINT-AUTHORITY` | Check the evaluated token's mint authority signal. | Confirmed active mint authority hard-blocks; absent or unrecognized signal is unknown. | 9 |
| `R-FREEZE-AUTHORITY` | Check the evaluated token's freeze authority signal. | Confirmed active freeze authority hard-blocks; absent or unrecognized signal is unknown. | 9 |
| `R-HONEYPOT` | Check the evaluated token's honeypot signal. | Confirmed positive signal hard-blocks; missing or explicitly unknown does not count as a negative. | 10 |
| `R-TRUST` | Check the approved minimum GeckoTerminal score, on the provider's documented scale. | Score below the minimum fails; unavailable or invalid score is unknown. Passing the score does not override a failing security flag. | 11 |
| `R-HOLDERS` | Check the approved maximum share held by the top 10 holders. | Share above the maximum fails; missing share is unknown even if another holder metric is present. | 12 |
| `R-DEVELOPER` | Check the approved maximum developer holding percentage. | Share above the maximum fails; absence is not zero. | 13 |
| `R-TRADERS` | Inspect documented top trader observations using an approved deterministic heuristic, preserving the observations behind a flag. | A flag must be explainable and is not proof that a wallet is a bot. Insufficient data is unknown; select the heuristic and review behavior before enabling it. | 14 |
| `R-TRADE-CAP` | Compare this candidate's spend to the approved per-trade cap with consistent valuation. | A candidate exceeding the hard cap blocks. Unusable valuation is unknown; it cannot authorize spend. | 16 |
| `R-DAILY-CAP` | Compare counted spend plus this candidate's spend against the approved daily cap for the wallet and budget window. | Hard-block a known breach. Missing or unreconciled accounting is unknown. Concurrent execution must not let separate checks collectively exceed the cap. | 17 |
| `R-PROGRAMS` | Check the applicable Solana program IDs of the candidate against the approved allowlist. Use identifiers tied to transaction evidence, not just venue names. | A program outside the allowlist hard-blocks. Incomplete program evidence is unknown. | 18 |
| `R-SIMULATION` | Simulate the same unsigned candidate before signing and check the result and balance effects against the authorized intent. | A known failed simulation or prohibited effect blocks. Missing simulation or incomplete balance evidence is unknown. A successful simulation is not an execution guarantee. | 19 |

## Policy lifecycle

1. The Agent Operator supplies natural-language rules. The LLM proposes a draft; it cannot set defaults that silently loosen policy or create an approved policy.
2. The validator checks the version, supported fields, required values, types, units, permitted ranges, and rule combinations. Reject unsupported rules and ambiguous drafts with actionable validation or clarification output; never silently omit a constraint.
3. The operator reviews the structured draft and approves the exact revision. Any subsequent change requires review again. Rejection or an invalid draft leaves the previous approved policy unchanged.
4. The protected workflow loads that version for each decision and records it. Quote-time or signing-time agent text cannot amend it. No LLM call is needed to make a verdict.

The original example about limiting memecoin allocation describes possible policy language. It is not a complete portfolio exposure rule: classification, population, valuation, and balance snapshot semantics would have to be specified first. Until then, the compiler must not silently accept it as enforced.

## Delivery and audit

| ID | Requirement | Stories |
| --- | --- | --- |
| `D-GATE` | All swaps on the protected path are evaluated before signing. A block, escalation, validation error, or expired/mismatched allow does not authorize signing. Audit-only consumers must not be described as protected signers. | 1, 26 |
| `D-EXPLAIN` | Return a structured verdict and all applicable results, including each failure and unknown, with traceable evidence. Attribute CoinGecko data wherever it is displayed. | 20–21, 31 |
| `D-ALTERNATIVE` | When supportable from the evidence, return a smaller size or different pool as a separate candidate or suggestion. Do not change or authorize the original intent. Evaluate a replacement before progression. | 22 |
| `D-REVIEW` | For a reviewable escalation, prepare a Squads draft containing the candidate plus reasons and evidence or an auditable reference. If a draft cannot safely be built or handed off, surface that without changing the verdict. The firewall does not approve, vote, or execute. | 27–28 |
| `D-SURFACES` | Expose the same policy workflow and structured decisions through a thin MCP server and a thin Solana Agent Kit plugin. | 29–31 |
| `D-REPLAY` | Permit offline evaluation with recorded provider observations and controlled quote, simulation, state, and time inputs. Replay cannot touch a real signer or publish a proposal. | 32 |
| `D-AUDIT` | Retain every decision with its intent, policy revision, candidate reference, results, evidence, replay/live marker, and known disposition. Report integration failures separately from the verdict. Redact credentials. | 33 |
| `D-DEMO` | Show that untrusted agent instructions cannot override policy, and provide a verified README path to reproduce the demo. Label live, recorded, and illustrative data distinctly. | 34–35 |

## Open decisions

Each item names the limit on implementation until the decision is settled. Record the approved outcome in this spec and, for consequential architectural tradeoffs, an ADR. Fixtures can use explicit test-only choices; they are not production policy defaults.

| ID | Decide before | Open question and interim guardrail |
| --- | --- | --- |
| `O-01` | Freezing public request or policy schemas | Supported intent modes, identity resolution, strict field names, threshold ranges, units, and which token or pool each rule applies to. Do not guess omitted asset identity or publish provisional field names as stable. |
| `O-02` | Enabling market decision rules for live signing | Quote deviation formula, fee basis, price source precedence and freshness limits; routed-pool and split-route size semantics; which source can prove token age. No signing when required comparability or freshness is undecidable. |
| `O-03` | Enabling daily cap on a signing path | Define spend valuation, wallet scope, time window and timezone, when spend counts, and the reservation/reconciliation behavior for concurrent requests and execution failures. A green offline cap test does not prove atomic enforcement. |
| `O-04` | Treating trader signals or policy exceptions as enforceable | Define the trader heuristic, sample sufficiency, and which failures are reviewable. Explicit hard restrictions remain hard; there is no implicit exception for unsupported inputs. |
| `O-05` | Giving a component signing authority | Select signer ownership, candidate/policy binding, expiry, rules for transaction program coverage and simulated effects, and the outcome if mandatory audit persistence fails. Keep the demo and replay read-only until this boundary is verified. |
| `O-06` | Writing a real Squads proposal | Decide whether drafts are local artifacts or submitted proposals, the authorized cluster and proposer, deduplication, data exposure, and how an explicit human decision relates to subsequent execution. A failed or incomplete escalation must not write an unsafe proposal. |
| `O-07` | Publishing interfaces or a runnable demo | Pin supported runtime and SDK versions, transport and error envelopes, fixture storage, log persistence/retention, and verified developer commands. Do not expose a connection or claim a successful run before that proof exists. |

See the [verification guide](../../docs/verification.md) for acceptance scenarios tied to all 35 stories and for the difference between an illustrative check, replay, and live proof.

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
