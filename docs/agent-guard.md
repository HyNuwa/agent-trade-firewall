# Mako Agent Guard — S3 / D-GATE

Opt in on the server with `MAKO_GUARD=1` and `SOLANA_RPC_URL` (HTTPS).
Restart the HTTP server or live stdio server. Check MCP `tools/list`; replay servers do not expose these checks.
Use an approved RPC: it sees wallet addresses and the entire unsigned transaction.
Do not expose a private quota publicly without an access or usage limit.

| MCP tool | Input |
| --- | --- |
| wallet_health | [Wallet address](account-checks.md) |
| transfer_preflight | [Transfer between wallets](account-checks.md) |
| transaction_preflight | [Unsigned transaction](transaction-preflight.md) |
| agent_guard | `{ "action": "transfer", "input": { "sender": "...", "recipient": "...", "amountAtomic": "100" } }` |

For `transaction`, supply transaction_preflight input. For `swap`, use the existing evaluate TradeIntent.
HTTP advertises swap only with API_COINGECKO configured. Live stdio uses the approved policy and its existing clients.
A swap block maps to deny, escalation to review, allow to allow. This does not invoke a Squads writer.
Missing RPC evidence cannot authorize a transfer. Transfers and transactions never return allow:
they do not establish the full authorized signing intent. Wallet allow describes account health only.
Never sign based solely on this report. Treat errors as a stop.

## Verifying the report

This is a separate format from a swap DecisionReceipt. Remove the receipt field and canonicalize
the remaining payload with canonicalizeJson. Recompute the SHA-256 hex digest and compare
with receipt.receiptHash. Check domain mako.guard.v1, action, freshness, and inputHash
(SHA-256 of canonical input, excluding the action wrapper). Verify signatureBase64 with
Ed25519 over the UTF-8 digest hex using a separately trusted key, never the response alone.
Pin the operator key independently. Set FIREWALL_ATTESTATION_PRIVATE_KEY_PEM and
FIREWALL_ATTESTATION_KEY_ID in server secrets for continuity; otherwise keys are ephemeral.
No wallet key is needed. Attestation signs a report only.
