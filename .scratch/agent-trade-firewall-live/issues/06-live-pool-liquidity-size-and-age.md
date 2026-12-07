# 06: Live route pools for liquidity, size and age

**What to build:** The gatherer matches the pool keys of the Jupiter route to CoinGecko onchain token pools. That fills `R-LIQUIDITY`, `R-SIZE` and `R-AGE` with live `reserve_in_usd` and `pool_created_at` Evidence.

See [spec](../spec.md) → Evidence mapping.

**Blocked by:** 05

**Status:** ready-for-agent

- [x] Only pools that are actually in the route are used. An unrelated liquid pool is never substituted (parent spec `R-SIZE`).
- [x] A route pool that CoinGecko does not return is unavailable Evidence.
- [x] Pool creation time is not presented as token creation time (parent spec `R-AGE`).
- [x] Tests cover a single-pool route, a multi-pool route and an unmatched pool.
