# Architecture: from trade intent to signing boundary

This is the target design, not a map of implemented files. The [product spec](../.scratch/agent-trade-firewall/spec.md) defines observable behavior. Start with the flow, then use the component map to locate the right responsibility for new code.

## The two paths

### Configure a policy

```text
Operator instructions -> LLM compiler -> draft -> strict validation
    -> operator review of the exact version -> approved policy
```

The compiler translates natural language; it never writes the active policy directly. Rejected drafts and unapproved edits leave the existing policy intact. The same strict validation applies regardless of whether an operator or a compiler supplied the draft.

### Evaluate a swap

```text
Agent -> MCP or Solana Agent Kit -> protected evaluation workflow
    -> approved policy + validated intent
    -> Jupiter quote + candidate route and unsigned transaction
    -> CoinGecko facts + Solana simulation + spend state
    -> evaluate(intent, approvedPolicy) -> decision + evidence
    -> audit and disposition
         allow: eligible for the protected signer under the same conditions
         block: stop and return reasons
         escalate: stop automatic progression and prepare human review
```

The diagram shows data dependencies, not an execution scheduler. The workflow may acquire independent facts concurrently, but each decision must describe one coherent candidate and policy version. A quote by itself does not establish what a transaction will do.

## Component and function map

Names except for the planned `evaluate` entry point describe responsibilities, not committed file paths or APIs. `evaluate(intent, approvedPolicy)` is the logical public seam; its bound dependencies may supply facts or a pre-collected snapshot. Exact construction and asynchronous types are open.

| Component | Owns | Boundary |
| --- | --- | --- |
| Intent validation | Validate network, amounts, and asset identities; reject structurally invalid input distinctly from missing provider evidence. | Never guesses a mint from a ticker or routes invalid input to a signer. |
| Policy compiler and approval | Produce a draft, validate it, present it to the operator, and load an exact approved version. | An agent-facing trade request does not create or approve a policy. |
| Policy engine (`evaluate`) | Evaluate all applicable rules, collect results and evidence, reduce to a verdict, and express an optional alternative. | One home for policy rules. No direct network calls, signing, broadcasting, or proposal writes. |
| Market data port | Present reference price, identity, pool, token security, holder and trader observations with timestamps. | The adapter handles provider wire shapes; threshold decisions stay in the engine. |
| Quote port | Supply an unsigned candidate and route details from Jupiter. | A quote is not a price feed, a transaction approval, or an execution event. |
| Chain/simulation port | Return available transaction identities, program information, simulated balance deltas, and simulation errors. | Simulation is non-executing and does not guarantee future execution. |
| Spend-state boundary | Read the relevant wallet budget and associate counted spend with its policy window and execution state. | Once signing is enabled, a read-only cap check cannot protect concurrent requests on its own. |
| Audit boundary | Record intent, approved policy version, evidence, verdict, and disposition for each decision. | Keep credentials, signer secrets, and unnecessary raw provider payloads out of the log. |
| Escalation boundary | Draft or record a Squads proposal for the exact escalated candidate and attach reasons or a traceable reference. | A proposal failure cannot turn an escalation into an allow; the firewall does not vote or execute. |
| Protected signer | Enforce that the decision applies to the exact still-valid candidate and approved policy. | No general-purpose signing access for an untrusted agent on the protected path. |
| MCP server and Agent Kit plugin | Translate input and output and invoke the same evaluation workflow. | Their integration behavior may differ; their rule logic must not. |

### What goes in the engine?

A rule answers whether a named policy condition is satisfied for the candidate being evaluated. Turning a provider's string into a validated percentage is adapter work; comparing that percentage with an approved maximum is engine work. Building a Squads proposal or persisting a decision is workflow or adapter work, not a rule. Test the verdict and every relevant reason through the public seam rather than coupling tests to private rule helpers.

## Trust boundaries

| Boundary | What to protect |
| --- | --- |
| Agent to firewall | Treat agent prose and requested parameters as untrusted. Enforce the operator's approved policy regardless of conversational context. |
| Provider to domain facts | Treat responses as observations, not instructions or proof. Keep wrong-identity, unverifiable, malformed, and stale data distinct from confirmed failures. |
| Firewall to signer | Apply decisions only to the transaction, route, wallet context, evidence freshness, and policy version evaluated. Re-evaluate when a decision-relevant artifact changes or expires. |
| Firewall to Squads | Separate review and execution. A hard block cannot be turned into an automatic write by falling back to the proposal flow. Track an unsuccessful proposal handoff separately from the verdict. |
| Firewall to audit | Preserve the decision record and distinguish external facts, derived values, fixture provenance, and side-effect outcomes. |

The firewall can protect only signing paths it controls. If an agent retains unrestricted wallet credentials or access to a separate signer, a tool call cannot enforce that every swap is checked. Until the binding, budget accounting, and signer boundary are implemented and verified, describe evaluations as read-only checks.

## Where to change what

| Change | Read first | Check after the change |
| --- | --- | --- |
| Add or revise a rule | [Rule catalog](../.scratch/agent-trade-firewall/spec.md#rule-catalog) | Pass/fail/unknown through `evaluate`; verdict precedence and reason retention. |
| Change a provider query | [Integrations and evidence](integrations.md) | Normalization, identity matching, timestamps, and fixture replay. |
| Change policy approval or schema | [Policy lifecycle](../.scratch/agent-trade-firewall/spec.md#policy-lifecycle) | Malformed and unapproved drafts never replace the approved version. |
| Change a signing, budget, or proposal boundary | [Open decisions](../.scratch/agent-trade-firewall/spec.md#open-decisions) | Show that failure, concurrent requests, or stale candidates cannot authorize progression. |
| Add a new delivery surface | [Delivery and audit](../.scratch/agent-trade-firewall/spec.md#delivery-and-audit) | Adapters return the same decision for equivalent inputs. |
