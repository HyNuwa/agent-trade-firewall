# 0003: Deterministic plain-language policy compiler with explicit approval boundary

To let non-technical Agent Operators define trading limits in plain English without sacrificing determinism or requiring an LLM API key to run the demo, we implement a deterministic rule parser (`src/policy-compiler.ts`) that compiles structured natural-language statements (such as `"max $50 per trade, min $50k liquidity, pool at least 24h old, block mint and freeze authority, min GT score 60, max 40% top 10 holders"`) into a strict `DraftPolicy` JSON object. Any unrecognized clause or ambiguous constraint is surfaced as an explicit warning/rejection rather than silently ignored, and the compiled `DraftPolicy` MUST pass `createOfflinePolicyLifecycle().review()` and explicit operator `approve()` before it can govern any evaluation.

## Considered Options

- **Call an external LLM (OpenAI/Anthropic/Gemini) directly from the web backend to compile policies:** Rejected as the sole path because it introduces a third required API key, adds non-deterministic parsing failures during judging, and costs latency/tokens for simple threshold rules. An optional LLM adapter can sit in front of the same `review()` validator later without changing the approval boundary.
- **Raw JSON editor only:** Rejected because non-technical traders and operators should not have to author raw JSON schemas (`maxSpendMicroUsd`, `maxDeviationBps`, `minReserveMicroUsd`) to set safe limits.

## Consequences

- Satisfies product spec stories 23–26 (`Policy lifecycle`): plain-language input, strict validation, explicit human review of the exact compiled revision, and zero LLM involvement at evaluation/signing time.
- Unit conversions (`$50` → `50000000` micro-USD, `5%` → `500` bps, `24h` → `86400000` ms, `$50k` → `50000000000` micro-USD) are tested deterministically through the policy compilation seam.
- Unsupported natural-language concepts (e.g., `"max 5% in memecoins"` or `"stop loss at -10%"`) are explicitly flagged as unsupported constraints instead of silently dropped, preserving the spec's honesty invariant.
