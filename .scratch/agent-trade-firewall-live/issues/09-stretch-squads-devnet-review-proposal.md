# 09: (Stretch) Squads devnet review proposal for escalations

**What to build:**
- A setup script creates a Squads multisig on devnet.
- When the decision is `escalate`, the firewall creates a proposal that carries a memo instruction with the `decisionRef` and a decision summary, and prints the Squads UI link.
- The proposal is a review record only. It never executes the mainnet swap.

See [spec](../spec.md) → Stretch.

**Blocked by:** 08

**Status:** ready-for-human

- [x] Only devnet is supported. The proposer key is a devnet-only key from the environment, never committed.
- [x] A failed proposal write is reported separately and does not change the verdict (`D-REVIEW`).
- [x] Replay and tests never write a proposal.
