# 11: Demo exercises the full rule set with readable output

**What to build:** The live and recorded demo runs under an Approved Policy that enables the CoinGecko-driven safety and market rules, not just `R-IDENTITY`, `R-PRICE` and `R-TRADE-CAP`. The judge then sees the firewall's differentiators: mint and freeze authorities, trust and holder concentration, pool liquidity and age, and Swap Candidate program IDs. The output also stays readable on video.

Context, from the 2026-12-07 live Pro review on `master`:
- The demo policy enables only three rules. The young pump.fun token escalates only because the intent has no CoinGecko ID.
- `R-PRICE` explanations print raw rational fractions, for example `15303370914003304354103858273/15352750000000000000000`.
- `test/demo.test.ts` fails when an install prints a harmless `bigint: Failed to load bindings` warning to stderr, which happens with `--ignore-scripts`.

- On 2026-12-07, Pro onchain token info returned `is_honeypot: "unknown"` for every Solana token checked: BONK, USDC, JUP, WIF, JLP, PYTH and SOL. The other values (`mint_authority`, `freeze_authority`, `gt_score`, top-10 share): BONK no/no/59/40.8%, JUP no/no/90/64.7%, SOL no/no/90/59.6%, USDC yes/yes/79/39.2%. A required `R-HONEYPOT` would therefore escalate every Solana swap.

See [spec](../spec.md) → Demo.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [x] The demo policy enables `R-IDENTITY`, `R-PRICE`, `R-TRADE-CAP`, `R-MINT-AUTHORITY`, `R-FREEZE-AUTHORITY`, `R-TRUST`, `R-HOLDERS`, `R-DEVELOPER`, `R-LIQUIDITY`, `R-AGE` and `R-PROGRAMS`. Thresholds are explicit demo values documented in the README, not production defaults. They are chosen so that canonical BONK passes (GT score about 59, top-10 share about 41% on 2026-12-07).
- [x] `R-HONEYPOT` is **not** enabled in the Solana demo policy. The README explains why: CoinGecko reports the honeypot signal as unknown on Solana, and on Solana the equivalent sell-blocking risks are an active mint authority and an active freeze authority, which are enforced. The demo output may show the honeypot observation as informational.
- [x] The healthy scenario is a small SOL → **canonical BONK** (`DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263`) swap through Jupiter. It sits next to the look-alike: same ticker, real Mint allowed, look-alike Mint blocked. USDC is no longer the healthy target, because its mint and freeze authorities are active and would correctly fail those rules.
- [x] The look-alike scenario still blocks on `R-IDENTITY`, and also reports its safety and market Rule Results from real token info and pools.
- [x] The young pump.fun scenario gathers token info, pools and a Jupiter candidate when a route exists. Its verdict follows the real data, which is most likely `block` on `R-AGE`, `R-TRUST` or `R-LIQUIDITY`. Unavailable facts stay `unknown`.
- [x] The demo shows at least one `escalate` that comes from unknown Evidence, not only from a missing CoinGecko ID. If no live scenario produces one, the demo explains which unknown fact caused it.
- [x] Each rule's explanation prints human-readable decimal values with units (for example `$0.9968 vs $1.0009 reference, deviation 41 bps, max 50 bps`). Exact rationals stay in the structured Evidence.
- [x] The demo test does not fail on unrelated stderr warnings. It asserts that stdout content and the exit code are correct, and that stderr contains no error or key material.
- [x] Committed recordings are recaptured with the keyless `--public` mode so `npm run demo` reproduces every verdict offline. Ticket 12 replaces them with a Pro capture.
- [x] `npm test`, `npm run typecheck` and all demos pass. The README's demo walkthrough matches the new output.
