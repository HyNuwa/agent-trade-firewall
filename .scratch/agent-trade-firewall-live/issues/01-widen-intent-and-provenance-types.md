# 01: Widen Trade Intent and Evidence provenance for live data

**What to build:** Prepare the existing offline firewall to accept live data without changing any current verdict.
- The Trade Intent gains a required output Mint (the Mint the agent wants to receive).
- The CoinGecko ID becomes optional.
- Evidence provenance accepts `live | recorded | synthetic`.
- Evidence sources include `Jupiter`, and timestamp meanings include `retrieved-at`.
- The decision mode can report `live`, `recorded` or `offline-synthetic`.
- The MCP `evaluate` tool and the Solana Agent Kit plugin expose the new intent shape.

See [spec](../spec.md) → Implementation Decisions → Contract changes.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] The intent schema requires the output Mint and treats the CoinGecko ID as optional. Unknown keys are still rejected (`D-GATE`).
- [ ] With a missing CoinGecko ID and a policy that requires `R-IDENTITY`, the result is `unknown` and the verdict is `escalate`.
- [ ] Evidence and decision types accept the widened provenance, source, timestamp-meaning and mode values.
- [ ] The existing synthetic suite, `npm run demo`, `npm run mcp:demo` and `npm run agent-kit:demo` still pass. Fixtures and demos are updated only to the new intent shape.
- [ ] The MCP and plugin tests cover the new intent shape and reject the old shape that has no output Mint.
