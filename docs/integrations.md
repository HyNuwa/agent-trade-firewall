# Integrations and evidence

Use this page to map provider data into firewall observations. These are intended adapters, not available clients. The [rule catalog](../.scratch/agent-trade-firewall/spec.md#rule-catalog) owns the policy thresholds and verdicts.

## CoinGecko endpoint map

These paths are relative to the CoinGecko API base URL. The table names the relevant documented response fields, not a coverage guarantee for every Solana mint, subscription, or time. Recheck the [provider's endpoint overview](https://docs.coingecko.com/reference/endpoint-overview) and the chosen plan before wiring a live adapter.

| Purpose | Endpoint | Normalize and retain |
| --- | --- | --- |
| Listed asset price | [`/simple/price`](https://docs.coingecko.com/reference/simple-price) | Query by CoinGecko ID, not an ambiguous symbol. Extract the requested quote-currency value and request `last_updated_at` using `include_last_updated_at=true` for freshness checks. |
| Onchain token price | [`/onchain/simple/networks/solana/token_price/{addresses}`](https://docs.coingecko.com/reference/onchain-simple-price) | Read `data.attributes.token_prices` by exact mint. The documented `last_trade_timestamp` is distinct from request or provider update time. A missing key for a requested mint is not a zero price. The selected pricing pool is not necessarily the candidate's routed pool. |
| Listed asset identity | [`/coins/{id}`](https://docs.coingecko.com/reference/coins-id) | Compare `platforms.solana` for the expected CoinGecko ID with the candidate mint. Keep the expected identity, observed canonical mint, and candidate mint distinct. |
| Pool reserve and age | [`/onchain/networks/solana/tokens/{token_address}/pools`](https://docs.coingecko.com/reference/top-pools-contract-address) | Match the candidate's pool identity; extract `reserve_in_usd` and `pool_created_at`. Volume describes activity, not reserve. A ranked list can omit a routed pool; absence from it is not a zero reserve. |
| Token security and concentration | [`/onchain/networks/solana/tokens/{address}/info`](https://docs.coingecko.com/reference/token-info-contract-address) | Read `gt_score`, `mint_authority`, `freeze_authority`, `is_honeypot`, `developer_holding_percentage`, and `holders.distribution_percentage.top_10`; preserve `holders.last_updated` where available for holder evidence. The public response example includes an explicit `unknown` honeypot value. |
| Trader observations | [`/onchain/networks/solana/tokens/{token_address}/top_traders`](https://docs.coingecko.com/reference/top-token-traders-token-address) | Preserve query/ranking context and the evidence used, such as `realized_pnl_usd`, `total_buy_count`, and `total_sell_count`. The response is a ranked sample, not a census or a bot label. |

### Observations from the initial probe

The original spec records a live probe on **2026-12-05**: an established token (BONK), a pump.fun token with trader data, and a very new token with null or unknown security fields. It also records a `404` when trader data was unavailable, and null holder PnL from [`top_holders`](https://docs.coingecko.com/reference/top-token-holders-token-address). The raw responses are not tracked here. Treat these as prior observations to validate and cover in fixtures, not a universal `404` contract, a statement about current conditions, or proof that a test suite has run.

The live gatherer exposes `top_traders` as informational Evidence only. `R-TRADERS` remains disabled, and holder-level PnL is outside the current scope. The contributor guide for replay is in [verification](verification.md#fixture-and-replay-contract).

For pool rules, the live gatherer matches Jupiter Build's `routePlan[].swapInfo.ammKey` to exact pool addresses in the candidate output Mint's CoinGecko pools query. It rounds reserves down to integer micro-USD and keeps `pool_created_at` separate from retrieval time and token age. Missing matches are unavailable Evidence; multi-pool routes retain pool Evidence but do not clear the pool rules while `O-02` is open.

## Evidence normalization

Each port should return either an observation or a typed explanation for its absence. Before handing observations to the policy engine:

1. **Identify the subject.** Preserve network and exact mint or pool; match the response to the request and candidate. A provider's symbol, token name, or display label does not establish identity.
2. **Validate values and units.** Parse numeric strings explicitly; preserve token decimals and atomic amounts; convert percentages and basis points consistently. Check domain ranges and preserve valid false and zero separately from absence.
3. **Preserve time semantics.** Record when the data was retrieved and any provider observation or update time separately. A pool creation time measures age; a last-trade time measures activity; neither is a substitute for a price update time without a defined rule. A replay clock must not refresh old evidence.
4. **Preserve lineage.** Include the provider and credential-free endpoint or operation, relevant query options, subject, value or absence reason, and timestamp meaning. A quote deviation or size-to-liquidity ratio cites both source observations and the policy threshold.
5. **Redact and attribute.** Read CoinGecko credentials from `API_COINGECKO`; never include a key or a credential-bearing URL in outputs, logs, or fixtures. Attribute displayed data according to [CoinGecko's attribution guide](https://brand.coingecko.com/resources/attribution-guide).

| Provider outcome | Expected treatment for a required observation |
| --- | --- |
| Documented, valid value for the expected subject | Return the value with units and source metadata. Rule outcome depends on policy. |
| Missing field, null, or provider-reported unknown | Return unavailable with field and cause; do not coerce to false, a safe value, or an empty successful sample. |
| Response subject does not match the requested mint or pool | Do not use it as evidence for that subject. This is distinct from a valid canonical-mint comparison that proves a mismatch. |
| Empty result or no-data response such as the observed trader `404` | Record the result and issue. Do not infer a safe token, or generalize the meaning of that status to other endpoints. |
| Timeout, rate limit, authorization failure, or provider outage | Record the unavailable observation and failure class, without credentials. A permitted retry or fallback still has to produce valid evidence within the freshness rule. |
| Invalid number, unit, timestamp, or response shape | Report the contract issue rather than fabricating a measurement. |
| Too old to satisfy the configured freshness rule | Preserve the available age and source metadata, but classify the required observation as unusable for this evaluation. |

## Other integration boundaries

| Integration | What to obtain or return | What not to infer |
| --- | --- | --- |
| [Jupiter Swap](https://developers.jup.ag/docs/swap) | From the selected integration path, get the quote, signedness and availability of candidate transaction material, route references, exact amounts/mints, and timing information available to the adapter. Retain which path produced the candidate. | A quote-only response is not a checked transaction. A price or aggregate route label does not establish all routed pools or program IDs. Select and document the supported API path before freezing the adapter. |
| [Solana RPC simulation](https://solana.com/developers/docs/rpc/http/simulatetransaction) | Obtain a simulation outcome for the same unsigned candidate with enough account/balance and program evidence for the active rules. Attach cluster, simulation context, candidate identity, and any limitations to the result. | Simulation success is not submission or confirmation. RPC errors or incomplete evidence are not clean results. |
| [Squads](https://docs.squads.so/main/development) | Prepare the review artifact from the same candidate, reasons, and policy revision. Distinguish an offline draft from a submitted proposal and report handoff errors separately. | A proposal reference is not a signer vote or execution. Offline mode never submits anything. |
| [MCP](https://modelcontextprotocol.io/docs/develop/build-server) | Expose the agreed request and decision contract with the same validation and rule outcomes as the engine. | The CoinGecko developer MCP configured in this repo is not the firewall MCP server. |
| [Solana Agent Kit](https://docs.sendai.fun/docs/v2/introduction) | Adapt the agent-facing action to the protected workflow and return the shared structured decision. | Adding a plugin does not remove other actions or control a wallet that can sign outside the protected workflow. |

Start adapter work offline. Add live verification only for the applicable plan, intended cluster and authorized operation; keep live calls, signing, and proposal submission out of ordinary fixture tests.
