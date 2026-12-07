# 12: Recapture demo recordings with the CoinGecko Pro API

**What to build:** Replace the committed demo recordings, which were captured from the keyless public endpoints, with a capture from `pro-api.coingecko.com`. The capture uses an Analyst key and includes the megafilter discovery. The offline demo then replays real Pro responses.

**Blocked by:** 11, 13

**Status:** done

- [x] `npm run demo -- --live --record <dir>` runs with `API_COINGECKO` and a public taker key, and the capture replaces `fixtures/recordings/demo`.
- [x] Before committing, a scan confirms that neither real key value nor any key header name appears anywhere in the recordings.
- [x] `npm test` and the offline `npm run demo` pass against the new recordings. The README states the capture date and that it came from the Pro API.

## Comments

- 2026-12-07: Captured with `npm run demo -- --live --record` against `pro-api.coingecko.com`: lookalike BLOCK, young pump.fun BLOCK, canonical BONK ALLOW, Scorch contrast ESCALATE. `live --record` now also captures the Scorch contrast. A scan found neither real key value nor any key header name in the recordings. The earlier keyless captures moved to `fixtures/recordings/public`, which the Pro-to-public URL test uses.
