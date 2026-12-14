# 02: Signed Decision Receipt (SHA-256 + Ed25519) & Live Solana Pool Scout

**What to build:**
- `src/receipt.ts`: canonical sorted-key JSON serializer (`canonicalizeJson`), `createDecisionReceipt()` with deterministic 64-char SHA-256 `receiptHash` + optional native `node:crypto` Ed25519 attestation signature, and `verifyDecisionReceipt()` (hash + signature verification).
- `src/pool-scout.ts`: CoinGecko Pro onchain `megafilter` client (`fetchRecentSolanaPools`) with sort options (`newest | volume | liquidity | transactions`), DEX filtering (`all | pump-fun | whirlpool | raydium | meteora`), 5-second timeout, and honest fallback to a committed `recorded` CoinGecko Pro snapshot (`fixtures/recordings/scout/solana-pools.json`).

See [spec](../spec.md) §4.2 and [ADR 0004](../../../docs/adr/0004-cryptographic-decision-receipts-and-client-verification.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] `canonicalizeJson()` produces identical output regardless of object key insertion order.
- [ ] `verifyDecisionReceipt()` validates both `receiptHash` (SHA-256) and `attestation` (Ed25519 when present), returning `valid: false` if any field or signature is mutated.
- [ ] `fetchRecentSolanaPools()` parses CoinGecko Pro megafilter responses with sort & DEX filters using injected fake `fetch` and falls back to labeled `recorded` data on timeout, HTTP error, or missing key.
- [ ] Committed `fixtures/recordings/scout/solana-pools.json` contains real CoinGecko Pro megafilter data with zero credentials and passes the existing credential-scan test.
- [ ] `test/receipt.test.ts` and `test/pool-scout.test.ts` pass; `npm test` and `npm run typecheck` stay green.
