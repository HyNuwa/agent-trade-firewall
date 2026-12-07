# 08: Live demo with three real scenarios, README and recordings

**What to build:** The prompt-injection demo runs against real data:
- a real look-alike BONK Mint is blocked by `R-IDENTITY` (canonical `DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263`);
- a pump.fun token minutes old, picked at run time from the CoinGecko onchain megafilter sorted by pool creation, is escalated;
- a small swap of a liquid listed token is allowed.

The demo keeps the override-rejection step. It supports `--record` and falls back to a committed, labeled recording.

See [spec](../spec.md) → Demo.

**Blocked by:** 03, 04, 05, 06

**Status:** ready-for-agent

- [x] The look-alike Mint comes from a CoinGecko onchain pool search and is confirmed real, with the BONK symbol. The README calls it a look-alike and does not accuse it of fraud.
- [x] Every Evidence line in the demo output shows its provenance (`live` or `recorded`) and attributes CoinGecko.
- [x] Committed recordings let `npm run demo` reproduce all three verdicts offline, and the key scan from ticket 03 passes.
- [x] The README has accurate "How CoinGecko API is used" and "How Solana is used" sections, the live and recorded run commands, and an implemented-versus-not-live table updated to what actually runs.
- [x] `.env.example` lists `API_COINGECKO` and `JUPITER_API_KEY` with empty values, plus the demo public key variable.

`D-DEMO` / `D-REPLAY`: the committed capture uses public CoinGecko/GeckoTerminal and Jupiter responses from 2026-12-07 UTC. The Pro megafilter flow is tested with injected responses, not live credentials.
