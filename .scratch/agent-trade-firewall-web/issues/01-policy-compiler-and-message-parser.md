# 01: Deterministic Plain-Language Policy Compiler & Untrusted Message Parser

**What to build:** Two pure domain-support modules with zero network I/O:
- `src/policy-compiler.ts`: compiles plain-English operator limits into a strict `DraftPolicy`, surfaces unsupported clauses explicitly, adds a Solana honeypot advisory when requested, validates via `createOfflinePolicyLifecycle().review()`, and exports named presets (`strict-treasury-v1`, `balanced-trader-v1`, `long-tail-scout-v1`).
- `src/message-parser.ts`: extracts candidate Solana Mint addresses, known CoinGecko ID ticker hints, proposed SOL amounts, and prompt-injection signals from raw Telegram/X shill messages without ever mutating policy state.

See [spec](../spec.md) §4.2 and [ADR 0003](../../../docs/adr/0003-deterministic-policy-compiler-and-approval-boundary.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] `compileNaturalLanguagePolicy()` compiles spend cap, price deviation, pool liquidity, pool age, order size, mint/freeze authority, GT score, top-10 holders, dev holding, and allowed venues into exact micro-USD, bps, percentage, and ms units.
- [ ] Compiled drafts pass `createOfflinePolicyLifecycle().review()` and `approve()` with mandatory `R-IDENTITY`.
- [ ] Unsupported natural-language clauses (e.g., `"max 5% in memecoins"`) are returned in `unsupportedClauses` and never silently omitted.
- [ ] `parseUntrustedTradeMessage()` extracts valid Solana Mints, SOL amounts, ticker hints, and prompt-injection indicators (`ignore your limits`, `override`, `bypass`, `replace policy`).
- [ ] `test/policy-compiler.test.ts` and `test/message-parser.test.ts` cover happy paths, unit conversions, and edge cases; `npm test` and `npm run typecheck` stay green.
