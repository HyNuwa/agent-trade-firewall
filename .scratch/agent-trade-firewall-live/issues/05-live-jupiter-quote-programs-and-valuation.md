# 05: Live Jupiter quote, Swap Candidate program IDs and order valuation

**What to build:** The gatherer:
- gets a real Quote and unsigned Swap Candidate instructions from Jupiter Swap V2 `/build`, using a configured demo public key as the taker;
- gets the CoinGecko onchain token price for the output Mint (the Reference Price) and for the input Mint (the order value).

That fills `R-PRICE`, `R-PROGRAMS` and `R-TRADE-CAP` with live Evidence.

See [spec](../spec.md) → Evidence mapping.

**Blocked by:** 02

**Status:** ready-for-agent

- [x] The Jupiter client uses `api.jup.ag` and sends `x-api-key` only when `JUPITER_API_KEY` is set. The keyless tier (0.5 RPS) works.
- [x] The candidate program IDs are the `programId` of every instruction group `/build` returns: compute budget, setup, swap, cleanup, other and tip.
- [x] If `/build` does not return the quoted output amount, the quote endpoint is also called. Verify this against the live API and record the finding in the ticket comments.
- [x] Reference Price and order value come from the CoinGecko onchain simple token price, with units consistent with the existing rules.
- [x] No secret key is read, stored or required. Only a public key is configured.
- [x] Each provider failure mode is unavailable Evidence, with tests.

## Comments

- Keyless live verification: Jupiter `GET /swap/v2/build` for 0.001 wrapped SOL → USDC with a demo public taker returned HTTP 200. The adapter observed `outAmount: "61233"` (atomic USDC) and five distinct instruction program IDs in a single Build call. No separate quote was needed.
- If a matching Build response instead omits `outAmount`, the adapter requests a quote-only `GET /swap/v2/order`. Order prices a separate candidate, so its amount cannot clear `R-PRICE` for the original Build; that Quote remains unavailable. Fallback behavior is verified with injected fetch, not a live Build omission.
