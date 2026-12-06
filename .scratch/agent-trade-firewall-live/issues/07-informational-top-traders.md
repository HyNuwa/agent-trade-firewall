# 07: Top-trader observations as informational Evidence

**What to build:** The gatherer reads CoinGecko onchain `top_traders` for the output Mint. The decision shows those observations next to the rule results without changing the verdict. `R-TRADERS` stays disabled.

See [spec](../spec.md) → Evidence mapping.

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] Each observation lists the wallet, realized PnL in USD, buy and sell counts, and average buy and sell prices, with its locator and retrieval time.
- [ ] The 404 for tokens without trader data, and any other failure, appears as unavailable informational Evidence and never changes the verdict.
- [ ] A test proves that the same snapshot gives the same verdict with and without trader observations.
