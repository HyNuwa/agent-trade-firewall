# 04: Live token security and holder metrics

**What to build:** The gatherer reads CoinGecko onchain token info for the output Mint. That fills `R-HONEYPOT`, `R-MINT-AUTHORITY`, `R-FREEZE-AUTHORITY`, `R-TRUST`, `R-HOLDERS` and `R-DEVELOPER` with live Evidence.

See [spec](../spec.md) → Evidence mapping.

**Blocked by:** 02

**Status:** ready-for-agent

- [x] The source fields are `is_honeypot`, `mint_authority`, `freeze_authority`, `gt_score`, the top-10 holder distribution and `developer_holding_percentage`, each cited with its locator and field.
- [x] A null field, a missing field and an `is_honeypot` of `"unknown"` are unavailable Evidence, never `false` or zero. An explicit zero holding stays a real measurement.
- [x] Tests built from real response shapes (one fresh pump.fun token, one listed token) produce the expected snapshot and verdict.
- [x] Provider failures follow the same failure-mode tests as ticket 02.
