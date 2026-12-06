# Verification and implementation order

This is an acceptance plan, not a test report. See the [README](../README.md#run-the-offline-tests) for the current offline test entry point and its scope. The [product spec](../.scratch/agent-trade-firewall/spec.md) owns requirements; the steps below show what would prove them.

## Test seams

| Seam | Supply | Assert |
| --- | --- | --- |
| Policy engine | An intent, exact approved policy, fixed evaluation time, and injected observations | Verdict, rule IDs and outcomes, reasons, evidence provenance, and any alternative. Cover `pass`, `fail`, and `unknown` without calling private rule helpers. |
| Policy validation and approval | Valid, malformed, ambiguous and revised drafts with explicit approval state | Validation errors are actionable; only the exact approved draft becomes active. Test the structured boundary, not exact LLM wording. |
| Provider adapter | Recorded or explicitly synthetic payloads, including unavailable observations | Identity matching, type/units/time normalization, and explicit absence reasons. No live API or credentials in ordinary tests. |
| Evaluation workflow | Fakes for spend, audit, signer, and escalation; an unsigned candidate | Every verdict is recorded, only eligible candidates reach the protected signer, and failures cannot silently change verdicts or permit a side effect. |
| MCP and Agent Kit | Equivalent requests through each public boundary | The same decision for the same approved inputs; useful input errors; no duplicate rule engine. |
| Demo | An isolated state, documented operating mode, approved policy, and known scenarios | A new operator can reproduce the claimed behavior without manual data editing, and the presentation identifies recorded versus live evidence. |

## Acceptance matrix

Story numbers refer to the [original user stories](../.scratch/agent-trade-firewall/spec.md#user-stories). Unless a row varies an input explicitly, use valid observations and passing results for other applicable rules so the result demonstrates the target rule.

| Stories | Requirement | Observable acceptance |
| --- | --- | --- |
| 1 | `D-GATE` | Through the protected entry point, passing evaluation applies only to the unchanged candidate. Blocked, escalated, invalid, expired, and mismatched cases do not reach the signer. |
| 2, 3 | `R-PRICE` | Run otherwise identical cases at and above the approved tolerance and with a stale or incompatible price. A policy with a different maximum changes the same quote's rule outcome. The reason cites the quote and reference. |
| 4, 5 | `R-IDENTITY` | A known listed identity with a matching mint passes. A different mint with the same ticker hard-blocks and shows both identities. Unresolved required identity does not allow. |
| 6 | `R-SIZE` | For an identified route, vary only the order amount against fixed reserve and assert the relative rule outcome changes. An unattributable route's observed liquidity is unknown. |
| 7 | `R-LIQUIDITY` | Compare known values below and at the approved minimum. No route-matched reserve must not be treated as zero or as a pass. |
| 8 | `R-AGE` | Freeze evaluation time and test a subject inside and outside the minimum-age boundary. When a policy targets token age, a pool timestamp alone does not satisfy it. |
| 9 | `R-MINT-AUTHORITY`, `R-FREEZE-AUTHORITY` | Toggle each flag independently: confirmed active blocks, confirmed inactive clears that rule, absent or unknown stays unknown. |
| 10 | `R-HONEYPOT` | A confirmed positive signal blocks; a documented negative clears the rule. Unknown is not negative. |
| 11 | `R-TRUST` | At the minimum the rule passes; below it fails; unavailable score is unknown. A good score does not clear a failed security rule. |
| 12, 13 | `R-HOLDERS`, `R-DEVELOPER` | Independently exceed each approved maximum, then supply a valid boundary value or omit the metric. The other metric cannot substitute for an absent one. |
| 14 | `R-TRADERS` | With an approved fixture heuristic, distinguish a sufficient sample that flags, a sufficient sample that does not, and an insufficient sample. Cite only observed features, not a claim of confirmed bot identity. |
| 15 | Verdict reduction | With otherwise passing inputs, any required unknown escalates. A hard failure plus an unknown blocks while retaining both results. Test absent, null, explicitly unknown, and stale inputs as applicable. |
| 16 | `R-TRADE-CAP` | The rule passes at the per-trade limit and hard-blocks just above it. Unknown spend valuation must not authorize signing. |
| 17 | `R-DAILY-CAP` | Count previous spend plus the current candidate. Test the chosen window boundary and a pair of protected requests that fit independently but not together; their accepted reservations cannot exceed the cap. |
| 18 | `R-PROGRAMS` | A fully known allowed program set clears the rule, a disallowed program blocks, and unresolved candidate program evidence is unknown. |
| 19 | `R-SIMULATION` | Expected effects clear the rule. A simulation failure or known prohibited balance effect blocks. Missing or incomplete simulation evidence cannot allow. |
| 20, 21 | `D-EXPLAIN` | Supply independent failures and unknowns in one evaluation. Verify none are hidden, sources and timestamp meanings are present, derived values identify their inputs, and non-CoinGecko facts are not attributed to CoinGecko. |
| 22 | `D-ALTERNATIVE` | A supported alternative appears as a separate suggestion without changing or authorizing the candidate. When none is supported, omit it. |
| 23, 24, 25 | Policy lifecycle | Turn an operator instruction into a reviewable draft. A valid draft before approval, a malformed draft, and a change after approval cannot replace the active policy. The operator can approve a valid exact revision. |
| 26 | `D-GATE`, policy lifecycle | The evaluated policy revision and behavior do not depend on agent prose. Run the signing-path evaluation with the policy compiler unavailable; no model response is needed. |
| 27, 28 | `D-REVIEW` | A safe-to-draft escalation carries the candidate, reasons, and evidence or an auditable reference. A hard block, insufficient candidate material, or proposal adapter failure does not authorize or execute a swap. |
| 29, 30, 31 | `D-SURFACES`, `D-EXPLAIN` | One public smoke test per delivery surface proves the shared decision contract and structured output. |
| 32 | `D-REPLAY` | The recorded fixture produces the expected verdict with network and credentials disabled; repeated runs preserve rule outcomes and provenance. No real signer or proposal writer is called. |
| 33 | `D-AUDIT` | Check persistence and traceability for allow, block, and escalate. Include an escalation that failed to hand off, and verify its verdict remains unchanged. No secrets appear in the record. |
| 34, 35 | `D-DEMO` | Show a documented attempt to override policy being denied by deterministic rules. Run the eventual README commands from a clean checkout and report whether they used live inputs or replay. |

## Fixture and replay contract

- Capture the established-token, trader-data, and newly launched-token scenarios described in the [probe notes](integrations.md#observations-from-the-initial-probe) before claiming recorded coverage. Also include adapter error responses and minimal hand-built synthetic cases for threshold boundaries.
- A fixture should carry provenance (recorded or synthetic), the provider/operation and relevant parameters, subject identity, retrieval time and any provider time, and sanitized values or status. Check applicable redistribution terms before committing captured payloads; do not publish credentials or private wallet context.
- For replay, fix the approved policy, quote, simulated candidate, spend state, and evaluation time as well as market inputs. Generate or ignore per-run identifiers in assertions. Preserve verdicts, reasons, and evidence identity; do not imply a live fetch or refresh old observations.
- Keep live smoke checks distinct from ordinary tests. An unavailable provider, wrong API plan, or skipped live check is not a passing integration.

### Synthetic decision examples

These cases illustrate verdict reduction; amounts and identifiers are made up for tests and are not market observations or default policy values.

| Given | Then |
| --- | --- |
| A candidate spends 30 units of test USD; 80 units already count in the same window against a hard 100-unit daily cap. The reference price check is also unknown, while spend is independently known in this fixture. | `R-DAILY-CAP` fails with 110 vs. 100, `R-PRICE` is unknown, and the aggregate decision is `block`. No automatic signing or proposal handoff. |
| The required honeypot observation is documented as unknown, other checks pass, and the exact unsigned candidate is available for review. | `R-HONEYPOT` is unknown and the verdict is `escalate`. A draft may be prepared with the original reason; no automatic signing. |
| All applicable rules pass for the candidate under policy revision A, but the candidate or current policy revision changes before signing. | The earlier `allow` does not apply to the changed context. The protected path needs a new evaluation. |

## Recommended delivery order

1. **First offline vertical slice:** create the Node.js/TypeScript test entry point and use an explicitly scoped fixture policy with a required identity check. Prove match, mismatch, and unavailable identity through `evaluate`, with a structured decision and cited observation. This is a read-only slice, not a full firewall.
2. **Extend policy and evidence:** implement validation and approval, then add price, pool, and token rules one public behavior at a time. Resolve relevant [open decisions](../.scratch/agent-trade-firewall/spec.md#open-decisions) before promising live coverage.
3. **Add guarded workflow:** implement quote/simulation, spend state, audit, and escalation; verify protected signing and any proposal writes separately before enabling either.
4. **Expose and demonstrate:** connect MCP and Agent Kit to the same workflow. Verify offline replay first; then run only explicitly authorized live integrations and replace the README's status with observed capabilities and commands.

For a three-minute demo, show the approved policy first, then a denied agent request with traceable evidence, a same-ticker mismatch, an escalation draft, and a healthy candidate. An unknown new token alone demonstrates escalation, not a block; use a known hard failure to show a block. A replayed allow is still not an executed swap. Follow the [track snapshot](track-ai-agents-rules.md#what-to-submit) for submission materials once the build exists.
