# 05: Live Jupiter quote, Swap Candidate program IDs and order valuation

**What to build:** The gatherer:
- gets a real Quote and unsigned Swap Candidate instructions from Jupiter Swap V2 `/build`, using a configured demo public key as the taker;
- gets the CoinGecko onchain token price for the output Mint (the Reference Price) and for the input Mint (the order value).

That fills `R-PRICE`, `R-PROGRAMS` and `R-TRADE-CAP` with live Evidence.

See [spec](../spec.md) → Evidence mapping.

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] The Jupiter client uses `api.jup.ag` and sends `x-api-key` only when `JUPITER_API_KEY` is set. The keyless tier (0.5 RPS) works.
- [ ] The candidate program IDs are the `programId` of every instruction group `/build` returns: compute budget, setup, swap, cleanup, other and tip.
- [ ] If `/build` does not return the quoted output amount, the quote endpoint is also called. Verify this against the live API and record the finding in the ticket comments.
- [ ] Reference Price and order value come from the CoinGecko onchain simple token price, with units consistent with the existing rules.
- [ ] No secret key is read, stored or required. Only a public key is configured.
- [ ] Each provider failure mode is unavailable Evidence, with tests.
