# 03: Record live provider responses and replay them honestly

**What to build:**
- A `--record` mode saves every provider response of a live evaluation to a recording file.
- Replay mode serves those responses through the same clients.
- Replayed Evidence is labeled `recorded` with its original retrieval time.
- The evaluation time is pinned to the recording time, so freshness rules behave as they did live.

See [spec](../spec.md) → Record and replay.

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] A recording stores the request URL without credentials, the status, the body and the retrieval time. It never stores request headers.
- [ ] Replaying a recording produces the same snapshot and verdict as the live run, with `recorded` provenance.
- [ ] Replay mode needs no API keys and makes no network calls.
- [ ] A test scans every committed recording and fails on key-shaped values or on the CoinGecko and Jupiter key header names.
