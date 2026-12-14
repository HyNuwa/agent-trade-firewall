# 0001: Functional core over Evidence snapshots for all delivery surfaces

We keep `evaluate(tradeIntent, approvedPolicy)` as a pure, synchronous function over a pre-collected Evidence snapshot rather than injecting network clients into the policy engine. Every delivery surface—CLI demo, stdio MCP server, Streamable HTTP MCP endpoint, Solana Agent Kit plugin, and the Web UI HTTP API—acts as a thin imperative shell that validates inputs, gathers a snapshot (live, recorded, or synthetic), calls `evaluate()`, and renders or returns the identical `Decision`.

## Considered Options

- **Inject async provider ports directly into `evaluate()`:** Rejected because it mixes network failure handling, timeouts, and recording/replay mechanics with deterministic threshold math, making the evaluator harder to audit and forcing every surface to wire provider mocks differently.
- **Duplicate light evaluation logic in the Web UI frontend:** Rejected because any drift between browser checks and MCP/plugin enforcement would break the core security guarantee and violate the single-seam verification contract.

## Consequences

- Every rule threshold, verdict precedence rule (`block > escalate > allow`), and unknown-is-not-safe invariant is guaranteed identical across the Web UI, MCP server, Solana Agent Kit plugin, and CLI demo.
- Live API keys (`API_COINGECKO`, `JUPITER_API_KEY`) stay strictly inside the server-side gatherer shell and are never exposed to the browser.
- Every Decision can be serialized together with its Evidence snapshot and deterministically re-evaluated or hashed into a verifiable `decisionRef`.
