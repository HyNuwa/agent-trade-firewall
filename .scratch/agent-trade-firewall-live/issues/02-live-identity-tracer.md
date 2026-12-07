# 02: Live identity evidence end to end (tracer bullet)

**What to build:** The first live path, end to end:
- A Trade Intent goes through the MCP `evaluate` tool in live mode.
- The new evidence gatherer calls CoinGecko `/coins/{id}` for the Canonical Mint.
- The decision returns `R-IDENTITY` with `live` CoinGecko Evidence.

The other rules report `unknown` for now (unavailable: "not gathered yet"), so the live verdict is `block` for a spoofed Mint and `escalate` otherwise.

See [spec](../spec.md) → Architecture, Evidence mapping, Configuration and secrets.

**Blocked by:** 01

**Status:** ready-for-agent

- [x] The CoinGecko client takes an injected `fetch` and clock, uses the Pro base URL and the `x-cg-pro-api-key` header from `API_COINGECKO`, and has a 5-second timeout. There are no retries and no cache.
- [x] The evidence gatherer takes a Trade Intent, an Approved Policy and clients, and returns the snapshot that the pure evaluator consumes. `evaluate` stays pure.
- [x] Identity Evidence cites the `/coins/{id}` locator, the `platforms.solana` field, a `retrieved-at` timestamp and `live` provenance.
- [x] Each of these is unavailable Evidence with a reason, never a pass: timeout, non-2xx, 429, malformed JSON, missing `platforms.solana`, and a missing CoinGecko ID. Each failure mode has its own test.
- [x] Live mode without `API_COINGECKO` is a startup validation error. The key never appears in decisions, errors or logs.
- [x] All tests use fake `fetch`. An optional live smoke test runs only behind an explicit environment flag.
