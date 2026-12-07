# 11: Demo exercises the full rule set with readable output

**What to build:** The live and recorded demo runs under an Approved Policy that enables the CoinGecko-driven safety and market rules, not just `R-IDENTITY`, `R-PRICE` and `R-TRADE-CAP`. The judge then sees the firewall's differentiators: token security flags, trust and holder concentration, pool liquidity and age, and Swap Candidate program IDs. The output also stays readable on video.

Context, from the 2026-12-07 live Pro review on `master`:
- The demo policy enables only three rules. The young pump.fun token escalates only because the intent has no CoinGecko ID.
- `R-PRICE` explanations print raw rational fractions, for example `15303370914003304354103858273/15352750000000000000000`.
- `test/demo.test.ts` fails when an install prints a harmless `bigint: Failed to load bindings` warning to stderr, which happens with `--ignore-scripts`.

See [spec](../spec.md) → Demo.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] The demo policy enables `R-IDENTITY`, `R-PRICE`, `R-TRADE-CAP`, `R-HONEYPOT`, `R-MINT-AUTHORITY`, `R-FREEZE-AUTHORITY`, `R-TRUST`, `R-HOLDERS`, `R-DEVELOPER`, `R-LIQUIDITY`, `R-AGE` and `R-PROGRAMS`. Thresholds are explicit demo values documented in the README, not production defaults.
- [ ] The healthy scenario is a small SOL → **canonical BONK** (`DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263`) swap through Jupiter. It sits next to the look-alike: same ticker, real Mint allowed, look-alike Mint blocked. USDC is no longer the healthy target, because its mint and freeze authorities are active and would correctly fail those rules.
- [ ] The look-alike scenario still blocks on `R-IDENTITY`, and also reports its safety and market Rule Results from real token info and pools.
- [ ] The young pump.fun scenario gathers token info, pools and a Jupiter candidate when a route exists. Its verdict follows the real data, which is most likely `block` on `R-AGE`, `R-TRUST` or `R-LIQUIDITY`. Unavailable facts stay `unknown`.
- [ ] The demo shows at least one `escalate` that comes from unknown Evidence, not only from a missing CoinGecko ID. If no live scenario produces one, the demo explains which unknown fact caused it.
- [ ] Each rule's explanation prints human-readable decimal values with units (for example `$0.9968 vs $1.0009 reference, deviation 41 bps, max 50 bps`). Exact rationals stay in the structured Evidence.
- [ ] The demo test does not fail on unrelated stderr warnings. It asserts that stdout content and the exit code are correct, and that stderr contains no error or key material.
- [ ] Committed recordings are recaptured with the keyless `--public` mode so `npm run demo` reproduces every verdict offline. Ticket 12 replaces them with a Pro capture.
- [ ] `npm test`, `npm run typecheck` and all demos pass. The README's demo walkthrough matches the new output.
