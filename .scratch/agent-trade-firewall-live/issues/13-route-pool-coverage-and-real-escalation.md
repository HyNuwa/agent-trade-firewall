# 13: Cover routed pools by address and show a real escalation

**What to build:** Live decisions find CoinGecko Evidence for the pools a Jupiter route actually uses, so a healthy swap can be allowed reliably. When the route goes through a pool that CoinGecko does not index, the demo shows the resulting `escalate` as a real example of unknown-is-not-safe. That replaces the illustrative omission.

Context, from the 2026-12-07 live Pro run of PR #24:
- **Canonical BONK escalated instead of being allowed.** Jupiter routed 100% through a Scorch pool (`EcARjmSG7K8AWxG2bT91qgD7cjFgDofSou3dyuWCZTv3`) that CoinGecko does not index. Both `/onchain/networks/solana/pools/{address}` and `/pools/multi/{address}` returned nothing (404 or empty), so `R-LIQUIDITY` and `R-AGE` were `unknown`.
- A minute later the same swap routed through Whirlpool. The route is not deterministic between runs.
- The gatherer only matches routed pools against the token's pools query, which returns 20 pools. A real routed pool outside that page is wrongly reported as not returned.
- The young pump.fun token got `R-PRICE` `unknown` with the reason "Jupiter quote is below micro-USD precision".
- Jupiter Swap V2 `/build` accepted `dexes=` and `excludeDexes=` without error. Whether they filter the route was not confirmed, because the route was already Whirlpool.

See [spec](../spec.md) → Evidence mapping, Demo.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Routed pool Evidence (reserve and creation time) comes from a lookup by pool address: CoinGecko onchain `pools/multi/{addresses}` for every pool in the route, not from the token's paginated pools list. A pool the lookup does not return stays unavailable with a reason naming the pool and its venue label.
- [ ] The Approved Policy can restrict routing to allowed venues. The gatherer passes that list to Jupiter (`dexes`) and records the requested venues in the Evidence. The demo policy allows venues that CoinGecko indexes. The implementer verifies against the live keyless API that the restriction changes the route, and records the result in the ticket comments.
- [ ] A Swap Candidate whose route uses a venue outside the allowed list fails `R-PROGRAMS`, or is reported as unknown when it cannot be classified. It never passes.
- [ ] The demo's escalate step is a real recorded case: a route through a pool CoinGecko does not index. The Scorch BONK route above is captured as a recording with `--public`; if a fresh capture is needed, any real unindexed routed pool works. The step is labeled as recorded real data, and the illustrative omission step is removed.
- [ ] The healthy SOL → canonical BONK swap is allowed in a fresh keyless live run with the venue restriction. The PR shows that run's output.
- [ ] `R-PRICE` can compare quotes for tokens priced below one micro-USD, using exact rationals or a finer unit, instead of reporting `unknown` for precision. Tests cover a pump.fun-scale price (around $0.0000001).
- [ ] `npm test`, `npm run typecheck` and all demos pass. The README walkthrough matches the new output.
- [ ] Do NOT merge the PR yourself; leave it open for review.
