# 0004: Signed Decision Receipts (SHA-256 + Ed25519) with client-side verification

Every evaluation computes a deterministic SHA-256 `decisionRef` over the canonicalized intent, policy revision, candidate reference, and evaluation context. We elevate this into a self-contained **Decision Receipt** artifact (`DecisionReceipt`) that bundles the `TradeIntent`, `ApprovedPolicy` revision/rules, `Decision` (with all `RuleResult`s and sourced `Evidence`), `receiptHash` (SHA-256 over canonical sorted-key JSON), and an optional **Ed25519 attestation signature** (`attestation`) whose public key is published at `/.well-known/firewall-attestation.json`. The Web UI exposes a zero-trust client-side **Receipt Verifier** using the browser Web Crypto API (`crypto.subtle.digest("SHA-256", ...)`) so anyone can paste or upload a receipt and verify its integrity locally without trusting our server or connecting a wallet.

## Considered Options

- **Trust server-rendered badges without an independently verifiable artifact:** Rejected because judges and auditors cannot tell whether a displayed `ALLOW`/`BLOCK` screenshot was edited or produced by the deterministic engine.
- **Require onchain Solana mainnet transactions for every evaluation receipt:** Rejected because mainnet writes cost real SOL, slow down pre-trade checks, and would require holding a funded hot private key on the web server, violating our non-custodial security model.

## Consequences

- Anyone can export a JSON Decision Receipt from the Web UI, CLI, or MCP output and independently verify both its SHA-256 digest in the browser and its Ed25519 attestation signature against `/.well-known/firewall-attestation.json`.
- Zero extra runtime dependencies are required: Ed25519 signing and verification use Node's built-in `node:crypto` module.
- When `SQUADS_DEVNET_REVIEW=1` is configured on an operator's server, escalated decisions continue to write an optional memo-only Squads v4 review draft on Solana devnet referencing the same `decisionRef`, giving an onchain audit anchor without touching mainnet funds.
- Canonical JSON serialization lives in a shared pure module (`src/receipt.ts`) so Node and browser verification produce byte-identical hashes.
