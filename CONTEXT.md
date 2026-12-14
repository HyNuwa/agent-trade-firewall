# Agent Trade Firewall Domain

This context describes how operators govern agent-proposed Solana swaps before signing.

## Language

### Who acts

**Agent Operator**:
The person or organization that sets limits for an agent and approves the policy that governs its trades.
_Avoid_: Agent, treasury signer, unless that is the role being described.

**Treasury Signer**:
A human authorized to review and act on a proposal for a multisig-controlled treasury.
_Avoid_: Policy compiler, automated signer.

### What is evaluated

**Trade Intent**:
A proposed Solana swap identifying the intended assets and amount; it does not grant permission to sign.
_Avoid_: Order execution, signed transaction.

**Swap Candidate**:
The specific route, quote, and unsigned transaction considered for a Trade Intent.
_Avoid_: Trade Intent when referring to the exact transaction.

**Mint**:
The onchain identity of a Solana token; two tokens sharing a ticker can have different Mints.
_Avoid_: Ticker, CoinGecko ID.

**Canonical Mint**:
The Solana Mint associated with the intended listed asset by the chosen CoinGecko evidence.
_Avoid_: Any mint with the same symbol.

**Reference Price**:
A CoinGecko market observation used as a benchmark for a Quote; it is not an executable price.
_Avoid_: Quote, guaranteed fill.

**Quote**:
An offer describing a particular Swap Candidate's exchange amounts and route at the time it was obtained.
_Avoid_: Reference Price, execution result.

### What governs the trade

**Draft Policy**:
A set of proposed rules and limits that has not yet been approved for enforcement.
_Avoid_: Active Policy.

**Approved Policy**:
The exact version of rules and thresholds accepted by an Agent Operator for enforcement.
_Avoid_: Model instructions, unreviewed policy.

**Rule Result**:
A finding for one applicable rule, accompanied by the Evidence or the reason that required Evidence was unavailable.
_Avoid_: Verdict, approval.

**Evidence**:
A sourced observation or derived fact that explains a Rule Result; an absent observation is not a measured zero.
_Avoid_: Model estimate, unattributed figure.

**Decision**:
The aggregate verdict and reasons for a Swap Candidate under an Approved Policy.
_Avoid_: Signature, executed swap.

**Escalation**:
A Decision that withholds automatic progression and calls for human review, with the original reasons preserved.
_Avoid_: Approval, policy override.

**Safer Alternative**:
A separate candidate or suggestion that may satisfy the policy; it does not inherit permission from the evaluated candidate.
_Avoid_: Automatically approved replacement.

**Decision Receipt**:
A self-contained, verifiable record pairing a Trade Intent, Approved Policy revision, Decision, and Evidence with a deterministic cryptographic digest so any party can confirm the outcome was not altered.
_Avoid_: Signed blockchain transaction, trade confirmation.

**Pool Scout**:
A discovery view listing newly observed Solana liquidity pools so an Agent Operator can inspect and evaluate them through the firewall before acting.
_Avoid_: Trade recommendation, vetted token list.
