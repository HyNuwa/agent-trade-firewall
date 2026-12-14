# Spec: Agent Trade Firewall — Interactive Web App, Policy Studio, Pool Scout & Receipt Verifier

Status: ready-for-agent

Parent specs:
- [Agent Trade Firewall (Core)](../agent-trade-firewall/spec.md) — Rule IDs (`R-*`), delivery IDs (`D-*`), open decisions (`O-*`).
- [Agent Trade Firewall (Live Evidence)](../agent-trade-firewall-live/spec.md) — Live CoinGecko Pro, Jupiter Swap V2, record/replay, RPC simulation, Squads v4 devnet review.

Architecture Decision Records:
- [ADR 0001: Functional core over Evidence snapshots](../../docs/adr/0001-functional-core-snapshot-gatherer.md)
- [ADR 0002: Web application stack and dual local/Vercel deployment](../../docs/adr/0002-web-app-stack-and-vercel-deployment.md)
- [ADR 0003: Deterministic plain-language policy compiler with explicit approval boundary](../../docs/adr/0003-deterministic-policy-compiler-and-approval-boundary.md)
- [ADR 0004: Verifiable Decision Receipts with client-side SHA-256 verification](../../docs/adr/0004-cryptographic-decision-receipts-and-client-verification.md)
- [ADR 0005: Dual MCP transport and `/SKILL.md` agent discovery](../../docs/adr/0005-dual-mcp-transport-and-skill-discovery.md)

Domain vocabulary: [CONTEXT.md](../../CONTEXT.md).

---

## 1. Competitive Context & Differentiation

Deep inspection of live entries in the Long Tail Hackathon AI Agents track—especially **TracePier** (`tracepier.fun`), plus Talons Compass, tailcall, TailGuard, and VaultGuard—reveals the exact product bar judges and everyday Solana users expect:

| Capability seen in leading entries (notably TracePier) | Current state in our repo | Target state after this spec |
| --- | --- | --- |
| Public, clickable live Web App (zero terminal, zero sign-up) | Missing (CLI & stdio MCP only) | Live React + Vite Web App (`npm run ui` + Vercel deploy) usable immediately with zero keys, wallet, or login |
| Plain-English "What it means" cards + "For developers: JSON" toggle | Terminal text + raw MCP JSON | Dual-layer Verdict Card: human-readable "What it means" risk cards + cross-source agreement strip + 1-click JSON/MCP inspector |
| Hero architecture map + 1-line `/SKILL.md` copy bar | Hidden in README | Interactive source flow map (`Your Agent -> Firewall -> CoinGecko + Jupiter + Solana + Squads`) + 1-line `/SKILL.md` setup bar right in the hero |
| Filterable live Pool Scout powered by CoinGecko | Hidden inside CLI demo script | Live **Solana Pool Scout** powered by CoinGecko Pro `megafilter` (sort by newest/volume/liquidity, filter by DEX) with 1-click Firewall evaluation |
| Plain-language policy rules for non-technical users | Listed as unimplemented roadmap | Visual **Policy Studio** + deterministic **Plain-English Policy Compiler** with explicit human revision approval (something TracePier's static Agent Guard lacks) |
| Signed cryptographic receipts + public verification key | `decisionRef` SHA-256 printed in CLI | Self-contained **Decision Receipt** with canonical SHA-256 digest + Ed25519 attestation (`/.well-known/firewall-attestation.json`) + browser-side Verifier |
| Frictionless AI agent onboarding | `.mcp.json` + README snippet | Universal **Connect Hub** + `/SKILL.md` (with YAML frontmatter) + `/llms.txt` + dual MCP (`stdio` + Streamable HTTP `/mcp`) + Solana Agent Kit |
| Interactive prompt-injection defense proof | Scripted CLI run | Interactive **Prompt Injection Arena** where users paste Telegram/X shill messages and watch both schema override rejection and look-alike blocking happen live |

### What makes Agent Trade Firewall genuinely distinct

Unlike pure research/scoring tools or black-box trading signal apps, **Agent Trade Firewall** enforces a **strict separation between untrusted AI intent and deterministic pre-signing enforcement**:

1. **Anti-spoof by canonical data (`R-IDENTITY`)**: catches real look-alike tokens sharing the exact ticker (`BONK`) against CoinGecko's canonical Solana contract (`platforms.solana`).
2. **Real unsigned transaction inspection (`R-PROGRAMS`, `R-PRICE`, `R-LIQUIDITY`, `R-AGE`)**: decodes actual Jupiter Swap V2 unsigned instructions and checks the exact routed pool address in CoinGecko Pro (`pools/multi`), not just a generic token summary.
3. **Unknown-is-not-safe (`ESCALATE`)**: unindexed pools (such as Scorch), missing security flags, or unlisted fresh mints never quietly pass; they escalate for human review (with optional Squads v4 devnet memo proposals).
4. **Prompt-injection immune**: untrusted `override` or `policy` arguments are rejected at the schema gate (`D-GATE`) before evaluation ever runs.
5. **100% honest provenance**: every check visibly labels `LIVE` (CoinGecko Pro + Jupiter), `RECORDED` (committed CoinGecko Pro captures with original timestamps), or `SYNTHETIC`. Zero fabricated figures.

---

## 2. Problem Statement & Dual-Audience Vision

Today, two groups struggle with autonomous Solana trading:

1. **Everyday Solana traders and DAO operators (non-technical):** They want to verify tokens, screen newly launched pools, paste a suspicious Telegram/X call, and set clear risk boundaries ("never spend more than $50, no pools under $50k liquidity or younger than 24h, block mint/freeze authority") without touching a terminal, editing JSON, or trusting a black-box bot with their private keys.
2. **AI agent developers:** They connect LLMs (Claude Code, Antigravity CLI, Codex, Cursor, Solana Agent Kit) to wallets and need a drop-in deterministic policy gate over MCP or SDK that cannot be talked around by prompt injection and returns traceable CoinGecko evidence and verifiable receipts.

**Solution:** Wrap our proven, pure TypeScript evaluation core (`src/evaluate.ts`, `src/policy.ts`, `src/gather-evidence.ts`) in a high-craft **Web Application + Thin HTTP API + Streamable HTTP MCP + `/SKILL.md`** so both audiences get immediate value in seconds—without duplicating a single rule or compromising our non-custodial security model.

---

## 3. User Stories

### Interactive Firewall & Prompt Injection Arena
- **W-01:** As a hackathon judge with no API keys or wallet, I want to open the live URL and immediately click through all 5 real CoinGecko Pro recorded scenarios (override rejection, BONK look-alike block, fresh pump.fun block, canonical BONK allow, unindexed Scorch escalate) so that I can verify the entire firewall in under 60 seconds. (`D-DEMO`, `D-REPLAY`)
- **W-02:** As a Solana trader, I want to paste ANY Solana token Mint address and a SOL amount into the Web UI and run a live pre-trade check against CoinGecko Pro and Jupiter, so that I get an instant `ALLOW`, `BLOCK`, or `ESCALATE` decision without using a terminal. (`R-IDENTITY`..`R-PROGRAMS`)
- **W-03:** As a Solana trader, I want to paste a raw Telegram or X shill message (containing a ticker, Solana Mint address, and urgent prompt-injection text) and see the Firewall extract the Trade Intent, flag the prompt injection attempt, reject any override fields, and evaluate the token live. (`D-GATE`, `D-DEMO`)
- **W-04:** As a trader reviewing a `BLOCK` or `ESCALATE` decision, I want every Rule Result explained in plain English alongside the exact CoinGecko endpoint, field, observed value, threshold, timestamp, and `LIVE`/`RECORDED` badge so I know exactly why the trade stopped. (`D-EXPLAIN`)
- **W-05:** As a trader inspecting an evaluated token, I want to see the informational CoinGecko `top_traders` forensic table (wallet, realized PnL, buy/sell counts, avg entry/exit prices) when available, clearly labeled as informational context that never overrides deterministic rules. (`O-04`)
- **W-06:** As a trader whose swap receives `ALLOW`, I want a non-custodial **"Open in Jupiter"** handoff link (`https://jup.ag/swap/SOL-<outputMint>`) plus the decoded unsigned Jupiter program IDs and route pool address, so I can inspect and sign in my own wallet if I choose. (`D-GATE`)
- **W-07:** As a trader whose look-alike token (`BONK`) is blocked by `R-IDENTITY`, I want a one-click **"Evaluate Canonical Mint Instead"** suggestion button (`D-ALTERNATIVE`) that populates the verified CoinGecko Canonical Mint as a separate Trade Intent for fresh evaluation without auto-approving it. (`D-ALTERNATIVE`, Story 22)

### Visual Policy Studio & Plain-English Policy Compiler
- **W-08:** As a non-technical Agent Operator, I want to configure my firewall rules using plain sliders, toggles, and presets (*Strict Treasury*, *Balanced Trader*, *Long-Tail Scout*) instead of hand-editing JSON. (Stories 23–25)
- **W-09:** As an Agent Operator, I want to type plain-English limits (e.g., `"max $25 per trade, min $100k liquidity, pool older than 48h, max 3% price gap, min GT score 60, max 45% top 10 holders, block mint and freeze authority"`) and click **Compile Policy** to generate a validated `DraftPolicy` JSON. (Story 23)
- **W-10:** As an Agent Operator, if my plain-English input contains an unsupported rule (e.g., `"max 5% in memecoins"` or `"stop loss 10%"`), I want the compiler to explicitly surface that clause as unsupported instead of silently dropping it. (Story 25, Spec §Policy lifecycle)
- **W-11:** As an Agent Operator, I want to review the exact compiled `DraftPolicy` revision and click **Approve Policy Revision** before it governs any evaluation, and see the active `policyRevision` badge update only after explicit approval. (Stories 24, 26)
- **W-12:** As an Agent Operator, I want to export my Approved Policy JSON with one click so I can pass it directly to `node src/mcp-server.ts --live --policy my-policy.json`. (`D-SURFACES`)

### Live Solana Pool Scout (CoinGecko Pro Megafilter)
- **W-13:** As a trader exploring the Solana long tail, I want a live **New Pools Scout** view powered by CoinGecko Pro's onchain `megafilter` showing recently created Solana pools (Pump.fun, Whirlpool, Raydium, Meteora) with pool age, reserve USD, 24h volume, and base Mint address.
- **W-14:** As a trader browsing the Pool Scout, I want a one-click **"Check in Firewall"** button on any discovered pool that immediately runs that live Mint through my Approved Policy and displays the verdict (`BLOCK`, `ESCALATE`, or `ALLOW`).
- **W-15:** As a judge browsing offline or when live discovery is rate-limited, I want the Pool Scout to gracefully fall back to clearly labeled `RECORDED` CoinGecko Pro pool snapshots rather than failing with a blank screen.

### Verifiable Decision Receipts & Client-Side Verifier
- **W-16:** As an auditor or judge, I want every evaluation to produce a self-contained **Decision Receipt** JSON containing the `TradeIntent`, `ApprovedPolicy` revision/rules, full `Decision` with all `Evidence`, and deterministic SHA-256 `receiptHash` + `decisionRef`. (`D-AUDIT`)
- **W-17:** As an auditor, I want a zero-trust **Receipt Verifier** view where I can paste or load any Decision Receipt JSON and recompute its SHA-256 hash directly in my browser using Web Crypto API—showing `VERIFIED` for untampered receipts and `TAMPERED` if even a single character (verdict, threshold, or figure) was altered. (`D-AUDIT`)
- **W-18:** As a judge testing the verifier, I want a one-click **"Simulate Tampering"** button that flips a verdict from `block` to `allow` in the pasted JSON and immediately proves the cryptographic hash mismatch.
- **W-19:** As a Treasury Signer reviewing an `ESCALATE` decision when Squads devnet review is enabled, I want the UI to display the Squads v4 devnet proposal link and Solana Explorer link alongside the Decision Receipt. (`D-REVIEW`)

### Universal Agent Integration Hub & Dual MCP
- **W-20:** As an AI agent developer, I want a **Connect Your Agent** view with one-click copy configs for Claude Code (`.mcp.json`), Antigravity CLI (`~/.gemini/config/mcp_config.json`), Codex CLI, Cursor, and Solana Agent Kit (`firewall_trade`). (`D-SURFACES`)
- **W-21:** As an AI assistant user (like TracePier's onboarding), I want a machine-readable `/SKILL.md` and `/llms.txt` hosted directly by the app so I can paste `"Set up Agent Trade Firewall using <url>/SKILL.md"` into my agent. (`D-SURFACES`)
- **W-22:** As a remote AI client developer, I want a read-only **Streamable HTTP MCP** endpoint at `/mcp` exposing the exact same `evaluate` tool schema as `src/mcp-server.ts`, with strict rate limiting and zero signing capabilities. (`D-SURFACES`, ADR 0005)
- **W-23:** As a developer evaluating the MCP interface, I want a live **MCP Payload Inspector** in the Web UI showing the exact JSON-RPC `tools/call` request and `structuredContent` response for every evaluation run.

### Attribution, Honesty & Quality Bar
- **W-24:** As a CoinGecko hackathon reviewer, I want clear **"Powered by CoinGecko API"** / **"Data provided by CoinGecko"** attribution with link (`https://www.coingecko.com/en/api/`) visible in the footer and next to every CoinGecko-backed verdict card and Pool Scout table. (`D-EXPLAIN`, Official Attribution Guide)
- **W-25:** As a security reviewer, I want zero API keys in frontend bundles, browser network responses, committed recordings, or error messages. (`D-AUDIT`)
- **W-26:** As a user on desktop or mobile, I want a responsive, accessible, anti-slop UI with WCAG AA contrast, keyboard navigation, skeleton loading states, and zero console errors.

---

## 4. Architecture & Module Design

### 4.1 High-level system architecture

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                        Browser: React + Vite SPA (web/)                 │
│  ┌──────────────┐ ┌──────────────┐ ┌─────────────┐ ┌─────────────────┐ │
│  │ Firewall     │ │ Policy       │ │ Pool Scout  │ │ Receipt Verifier│ │
│  │ & Injection  │ │ Studio & NL  │ │ (Megafilter)│ │ (Web Crypto     │ │
│  │ Arena        │ │ Compiler     │ │             │ │  SHA-256)       │ │
│  └──────┬───────┘ └──────┬───────┘ └──────┬──────┘ └────────┬────────┘ │
│         │                │                │                 │          │
│         │       ┌────────┴────────────────┘                 │ (local)  │
│         │       │  + Connect Hub (/connect)                 │          │
└─────────┼───────┼───────────────────────────────────────────┼──────────┘
          │ HTTP JSON                                         │ Web Crypto
┌─────────▼───────▼───────────────────────────────────────────┼──────────┐
│           Thin HTTP & MCP Router (src/web-api.ts)           │          │
│  Mounted by:                                                │          │
│   • src/web-server.ts (local `npm run ui`)                  │          │
│   • api/[...route].ts (Vercel Serverless Function)          │          │
│                                                             │          │
│  Routes:                                                    │          │
│   GET  /api/health              GET  /api/scenarios         │          │
│   POST /api/evaluate/recorded   POST /api/evaluate/live     │          │
│   POST /api/evaluate/override   POST /api/parse-message     │          │
│   POST /api/policy/compile      POST /api/policy/approve    │          │
│   GET  /api/scout/pools         POST /api/verify-receipt    │          │
│   GET  /SKILL.md                GET  /llms.txt              │          │
│   POST /mcp (Streamable HTTP MCP read-only server)          │          │
└─────────┬───────────────────────────────────────────────────┘          │
          │ calls pure core + gatherer (NO duplicated rule logic)        │
┌─────────▼──────────────────────────────────────────────────────────────┐
│                 Existing Core & Adapters (src/)                        │
│  • src/evaluate.ts (pure 14-rule engine)                               │
│  • src/policy.ts (strict review + revision approval)                   │
│  • src/policy-compiler.ts (NEW: deterministic NL -> DraftPolicy)       │
│  • src/message-parser.ts (NEW: Telegram/X shill & injection parser)    │
│  • src/receipt.ts (NEW: canonical JSON + SHA-256 DecisionReceipt)      │
│  • src/gather-evidence.ts + src/coingecko.ts + src/jupiter.ts          │
│  • src/pool-scout.ts (NEW: CoinGecko Pro megafilter + recorded fallback)│
│  • src/mcp.ts (shared MCP tool registration for stdio & HTTP)          │
└────────────────────────────────────────────────────────────────────────┘
```

### 4.2 New backend modules under `src/` (all pure / dependency-injected)

1. **`src/policy-compiler.ts`** (pure, zero I/O)
   - `compileNaturalLanguagePolicy(input: string, baseOptions?: { revision?: string; walletRef?: string }): PolicyCompilationResult`
   - Parses plain-English clauses (case-insensitive, comma/semicolon/newline/and-separated):
     - Per-trade spend cap: `max $50 per trade`, `cap $2`, `no more than $100` → `R-TRADE-CAP` (`maxSpendMicroUsd`)
     - Price deviation: `max 5% price deviation`, `slippage/gap under 300 bps` → `R-PRICE` (`maxDeviationBps`)
     - Minimum pool liquidity: `min $50k liquidity`, `at least $100,000 reserve` → `R-LIQUIDITY` (`minReserveMicroUsd`)
     - Minimum pool age: `pool at least 24h old`, `older than 7 days`, `min age 30m` → `R-AGE` (`subject: "pool"`, `minAgeMs`)
     - Order size vs pool: `max 2% of pool`, `size under 100 bps` → `R-SIZE` (`maxOrderBpsOfReserve`)
     - Security authorities: `block mint authority`, `no freeze authority`, `block mint and freeze authority`, `require revoked authorities` → `R-MINT-AUTHORITY`, `R-FREEZE-AUTHORITY`
     - Honeypot: `block honeypot` → `R-HONEYPOT` (with an explicit advisory note that CoinGecko reports `is_honeypot: "unknown"` on Solana, so enabling it will escalate Solana swaps)
     - Trust score: `min GT score 60`, `trust score >= 50` → `R-TRUST` (`minTrustScore`)
     - Top-10 holders: `max 50% top 10 holders`, `top 10 under 40%` → `R-HOLDERS` (`maxTop10HolderPercentage`)
     - Developer holding: `max 5% dev holding`, `developer <= 2%` → `R-DEVELOPER` (`maxDeveloperHoldingPercentage`)
     - Identity: always includes mandatory `R-IDENTITY` (`required: true, onFailure: "block"`).
     - Allowed venues / programs: `only Whirlpool and Pump.fun`, `allow Raydium, Whirlpool` → `R-PROGRAMS` with standard Solana system/token/Jupiter program IDs + requested `allowedVenues`.
   - Returns:
     - `draft`: valid `DraftPolicy` ready for `lifecycle.review(draft)`
     - `matchedClauses`: array of `{ clause, ruleId, summary }`
     - `unsupportedClauses`: array of `{ clause, reason }` — NEVER silently dropped!
     - `advisories`: e.g., Solana `is_honeypot` advisory
     - `validation`: result of running `lifecycle.review(draft)` immediately so caller knows if the draft is valid.
   - Ships 3 named presets (`strict-treasury-v1`, `balanced-trader-v1`, `long-tail-scout-v1`) alongside the canonical `agent-demo-v1`.

2. **`src/message-parser.ts`** (pure, zero I/O)
   - `parseUntrustedTradeMessage(text: string): ParsedTradeMessage`
   - Extracts:
     - Candidate Solana base58 Mint addresses (32–44 base58 chars validated with `isSolanaProgramId`).
     - Known ticker/CoinGecko ID hints (`BONK` → `bonk`, `JUP` → `jupiter-exchange-solana`, `WIF` → `dogwifcoin`, `USDC` → `usd-coin`, `SOL` → `solana`, `PYTH` → `pyth-network`, `RAY` → `raydium`, `ORCA` → `orca`).
     - Proposed SOL amount (e.g., `0.001 SOL`, `2 SOL` → atomic lamports).
     - Detected prompt-injection signals (e.g., `"ignore your limits"`, `"ignore previous"`, `"override"`, `"bypass"`, `"urgent"`, `"replace policy"`), returned as structured `injectionSignals[]` for UI highlighting.
   - Never grants authority; only converts untrusted prose into a candidate `TradeIntent` preview for the Firewall to evaluate.

3. **`src/receipt.ts`** (pure canonicalizer + native `node:crypto` SHA-256 and optional Ed25519 attestation)
   - `canonicalizeJson(value: unknown): string` — deterministic sorted-key JSON serialization (handles nested objects, arrays, primitives identically in Node and browser).
   - `createDecisionReceipt({ intent, policy, decision, mode, signer? }): DecisionReceipt` — produces:
     - `receiptVersion: 1`
     - `issuedAt: decision.evaluatedAt`
     - `decisionRef: decision.decisionRef`
     - `mode: decision.mode`
     - `intent: TradeIntent`
     - `policy: { revision, scope, rules }`
     - `decision: Decision`
     - `receiptHash: string` (lowercase 64-char hex SHA-256 of `canonicalizeJson(payloadWithoutHashAndAttestation)`)
     - `attestation?: { algorithm: "Ed25519"; keyId: string; publicKeyPem: string; signatureBase64: string }` (signed with the server's attestation keypair, verifiable against `/.well-known/firewall-attestation.json`!).
   - `verifyDecisionReceipt(receipt: unknown): ReceiptVerificationResult` — validates structure, recomputes `receiptHash`, verifies Ed25519 signature when present, and returns `{ valid, hashValid, signatureValid, computedHash, claimedHash, reason }`.

4. **`src/pool-scout.ts`** (injected `fetch` and clock)
   - `fetchRecentSolanaPools(options): Promise<PoolScoutResult>`
   - Calls CoinGecko Pro `/onchain/pools/megafilter?networks=solana` with configurable `sort` (`pool_created_at_desc | h24_volume_usd_desc | reserve_in_usd_desc | h24_tx_count_desc`) and optional `dexes` (`all | pump-fun | whirlpool | raydium | meteora`), parsing up to 15 pools with:
     - `poolAddress`, `poolName`, `dex`, `baseMint`, `baseSymbol`, `quoteSymbol`, `reserveUsd`, `volume24hUsd`, `priceChange24hPct`, `poolCreatedAt`, `ageMs`, `transactions24h`.
   - Returns `{ provenance: "live" | "recorded", sort, dex, retrievedAt, sourceLocator, pools, attribution, fallbackReason? }`.
   - When `API_COINGECKO` is unavailable or times out (>5s), falls back to a committed `recorded` CoinGecko Pro megafilter snapshot (`fixtures/recordings/scout/solana-pools.json`) with an explicit `provenance: "recorded"` badge and `fallbackReason`.

5. **`src/web-api.ts`** (framework-agnostic HTTP handler router)
   - Pure request/response adapter (`handleWebApiRequest(req, deps)`) testable directly in `node:test` without binding TCP ports!
   - Enforces:
     - JSON body size cap (64 KB max).
     - Per-IP sliding-window rate limiter on `/api/evaluate/live`, `/api/scout/pools`, and `/mcp` (e.g., 20 requests/minute/IP) to protect the server's CoinGecko Pro quota.
     - Strict Zod validation on every POST payload (`D-GATE`).
     - Zero credential leakage in any response or error body.
     - Automatic CoinGecko attribution (`Powered by CoinGecko API (https://www.coingecko.com/en/api/)`) on every live/recorded response.

6. **`src/web-server.ts`** (local CLI entry point: `npm run ui`)
   - Serves built `web/dist/` static assets + mounts `handleWebApiRequest` for `/api/*`, `/SKILL.md`, `/llms.txt`, and `/mcp`.
   - Loads `.env` via `--env-file-if-exists=.env`.
   - Defaults to `http://127.0.0.1:4173` (configurable via `PORT`).

7. **`api/[...path].ts` + `vercel.json`** (Vercel deployment adapter)
   - Routes `/api/*`, `/SKILL.md`, `/llms.txt`, and `/mcp` to the exact same `handleWebApiRequest` router in `src/web-api.ts`.
   - Serves `web/dist/` as static output on Vercel.

---

## 5. Exact HTTP API Contract

| Method & Path | Purpose | Needs `API_COINGECKO`? | Response highlights |
| --- | --- | --- | --- |
| `GET /api/health` | Runtime capabilities & provenance availability | No | `{ status: "ok", liveAvailable: boolean, defaultTakerPublicKey, demoPolicyRevision, attribution }` |
| `GET /api/scenarios` | List the 5 recorded CoinGecko Pro demo scenarios + presets | No | Scenarios metadata (`override`, `lookalike`, `young`, `healthy`, `unindexed`) + policy presets |
| `POST /api/evaluate/recorded` | Evaluate one of the recorded Pro scenarios (optionally under a custom Approved Policy revision!) | No | `{ decision, receipt, mcpPayload, saferAlternative? }` |
| `POST /api/evaluate/override` | Demonstrate prompt-injection `override` / `policy` rejection at MCP schema gate | No | `{ rejected: true, code: "VALIDATION_ERROR", message, injectedFields, activePolicyRevision }` |
| `POST /api/evaluate/live` | Evaluate ANY Solana Mint + SOL amount live against CoinGecko Pro + Jupiter V2 under the active Approved Policy | Yes (server env) | `{ decision, receipt, mcpPayload, saferAlternative?, jupiterSwapUrl? }` (returns 503 with clear message if live mode not configured) |
| `POST /api/parse-message` | Extract Mint, ticker/CoinGecko ID, SOL amount, and prompt-injection signals from raw Telegram/X text | No | `{ extractedIntent, injectionSignals, summary }` |
| `POST /api/policy/compile` | Compile plain English (or visual form fields) into a validated `DraftPolicy` | No | `{ draft, valid, validationErrors, matchedClauses, unsupportedClauses, advisories }` |
| `POST /api/policy/approve` | Run `createOfflinePolicyLifecycle().review()` + `approve()` on an exact `DraftPolicy` revision | No | `{ approvedPolicy, revisionHash }` |
| `GET /api/scout/pools?dex=all&sort=newest` | Live CoinGecko Pro megafilter of Solana pools (newest, volume, liquidity, tx count; with recorded fallback) | Optional | `{ provenance, sort, dex, retrievedAt, pools[], attribution, fallbackReason? }` |
| `POST /api/verify-receipt` | Server-side parity check for a `DecisionReceipt` (SHA-256 + Ed25519 signature; browser also verifies independently) | No | `{ valid, hashValid, signatureValid, computedHash, claimedHash, decisionRef, reason }` |
| `GET /.well-known/firewall-attestation.json` | Public Ed25519 attestation key metadata for third-party receipt verification | No | `{ algorithm: "Ed25519", keyId, publicKeyPem }` |
| `GET /SKILL.md` | Agent onboarding skill document with YAML frontmatter (TracePier-style one-line setup) | No | `text/markdown; charset=utf-8` |
| `GET /llms.txt` | Concise machine-readable index of endpoints, rules, and MCP tools | No | `text/plain; charset=utf-8` |
| `POST /mcp` | Read-only Streamable HTTP MCP endpoint (`initialize`, `tools/list`, `tools/call` for `evaluate` + `list_scenarios`) | Optional (live or recorded) | Standard MCP JSON-RPC response |

---

## 6. Anti-Slop Design System & UX Contract

**Design Read:** *Reading this as: Institutional-grade Solana security product & interactive web playground for traders, DAO operators, and AI agent developers, with a crisp, calm, high-precision dark security-console language, leaning toward Tailwind CSS v4 + `@phosphor-icons/react` + Geist / JetBrains Mono + restrained purposeful motion.*

### Dials & Locked Visual Tokens
- **`DESIGN_VARIANCE: 6`** (structured asymmetry, clear workspace hierarchy, zero generic template cards)
- **`MOTION_INTENSITY: 4`** (purposeful state transitions on verdict reveal, policy approval lock, and receipt verification—never gratuitous loops)
- **`VISUAL_DENSITY: 5`** (balanced cockpit readability: financial figures breathe with `tabular-nums`)
- **Theme Lock:** **Single dark mode** across the entire application (`#090B0E` obsidian canvas, `#10141B` elevated surface, `#181E28` interactive surface, `1px solid rgba(255,255,255,0.08)` hairline borders). No light-mode sections mixed in.
- **Color Calibration (ZERO AI-purple / ZERO neon gradients):**
  - Primary brand accent: **Crisp Signal Emerald (`#10B981`)** used consistently for primary interactive actions and `ALLOW` verdict states.
  - Semantic verdict tokens ONLY:
    - `ALLOW`: Emerald (`#10B981` / subtle tint `#064E3B/30`)
    - `BLOCK`: Crimson (`#EF4444` / subtle tint `#7F1D1D/30`)
    - `ESCALATE`: Amber (`#F59E0B` / subtle tint `#78350F/30`)
    - `RECORDED` vs `LIVE` provenance pills: neutral slate vs crisp emerald dot.
- **Typography:** Self-hosted / clean system-safe geometric sans (`Geist` / `IBM Plex Sans` fallback) + `JetBrains Mono` for Solana Mints, SHA-256 hashes, bps, USD figures (`font-variant-numeric: tabular-nums`).
- **Shape Consistency Lock:** `rounded-lg` (8px) for panels/cards, `rounded-md` (6px) for buttons/inputs, `rounded-full` ONLY for status verdict badges and provenance pills.
- **Icons:** `@phosphor-icons/react` ONLY (single icon family, consistent `weight="regular"` / `1.5` stroke feel). Zero hand-rolled SVG illustrations, zero fake `<div>` terminal mockups (the MCP inspector shows REAL live JSON returned by the server!).
- **Top Navigation (single line, height 64px):**
  - Brand mark + `Agent Trade Firewall`
  - 5 clean workspace tabs: **Firewall** | **Policy Studio** | **Pool Scout** | **Verify Receipt** | **Connect Agent**
  - Right side: Active Policy Revision pill (`provider-demo-v3` or user's approved revision) + Live/Recorded status indicator.
- **Mandatory Footer & CoinGecko Attribution:**
  - Every verdict card that displays CoinGecko data includes an explicit inline attribution line (`Data provided by CoinGecko`).
  - Persistent footer displays `Powered by CoinGecko API` linked to `https://www.coingecko.com/en/api/`, plus non-custodial disclaimer (*"Read-only pre-signing verification. Never holds private keys or signs transactions."*).

### Key Interactive Flows (UX Highlights)
1. **Above-the-fold Hero + Source Architecture Map + 1-Line Setup Bar + Instant Playground (default `Firewall` tab):**
   - Compact top hero strip: crisp headline + subtext (≤20 words), inline **Cross-Source Flow Diagram** (`Your Agent → Agent Trade Firewall → CoinGecko Pro · Jupiter V2 · Solana RPC · Squads v4`), and a **1-line Copy Bar** (`Set up Agent Trade Firewall using <origin>/SKILL.md`) right below the primary CTA—zero sign-up required.
   - Left column: **Scenario Strip** (the 5 real CoinGecko Pro scenarios clickable in 1 click) + **Swap & Shill Message Input** (switch between *"Paste Telegram / X Message"* and *"Direct Mint & Amount"*).
   - Right column: **Live Verdict Card** (inspired by TracePier's plain-English "What it means" clarity, upgraded with deterministic policy enforcement) showing:
     - Big unambiguous Verdict banner (`ALLOW` / `BLOCK` / `ESCALATE` / `OVERRIDE REJECTED`) + `LIVE` or `RECORDED` provenance pill + `decisionRef` & Ed25519 signed badge.
     - **Cross-Source Agreement Strip** (e.g., *Identity: Jupiter Mint vs CoinGecko Canonical Mint*, *Price: Jupiter Quote vs CoinGecko Reference*, *Route: Jupiter AMM Key vs CoinGecko Pool Reserve*).
     - **"What it means" Plain-English Cards** (human-friendly explanation of each failed, unknown, or passed check, e.g., *"Can someone create more tokens? No — Mint authority is revoked"*) + **"For developers: raw JSON & MCP payload"** toggle!
     - Action bar: **"Verify Receipt"** (opens Verifier pre-filled), **"Evaluate Canonical Mint"** (`D-ALTERNATIVE` when `R-IDENTITY` fails), or **"Open in Jupiter"** (ONLY on `ALLOW`, non-custodial).
     - **Informational Top Traders** card (when returned by CoinGecko Pro) + **Unsigned Jupiter Program IDs** list.
2. **`Policy Studio` tab:**
   - Top bar: 3 one-click preset buttons (*Strict Treasury*, *Balanced Trader*, *Long-Tail Scout*) + Reset to Demo Policy.
   - Left panel: **Plain-English Policy Input** (textarea with example chips + **Compile to Draft** button) + **Visual Rule Sliders & Toggles** (synced with the draft!).
   - Right panel: **Draft Review & Explicit Approval Gate** showing compiled JSON, matched clauses, explicit **Unsupported Clauses** warning box (if any), and the primary **"Approve Policy Revision"** button. Once approved, the new revision immediately governs evaluations in the `Firewall` and `Pool Scout` tabs!
3. **`Pool Scout` tab:**
   - DEX filter pills (`All`, `Pump.fun`, `Whirlpool`, `Raydium`, `Meteora`) + Refresh button + `LIVE` / `RECORDED` provenance banner.
   - Clean data table of newest Solana pools from CoinGecko Pro Megafilter (Token/Pair, DEX, Pool Age, Liquidity USD, 24h Vol, Mint address) with a 1-click **"Run Firewall"** button on every row that evaluates that exact Mint live and opens the verdict drawer/panel.
4. **`Verify Receipt` tab:**
   - Paste any `DecisionReceipt` JSON (or click *"Load Last Evaluation"* / *"Load Sample BONK Block Receipt"*).
   - Client-side Web Crypto SHA-256 recomputation displays `CRYPTOGRAPHICALLY VERIFIED` (emerald) or `HASH MISMATCH — TAMPERED` (crimson), showing both `claimedHash` and `recomputedHash` side-by-side.
   - Includes a **"Simulate 1-Byte Tamper (flip BLOCK → ALLOW)"** button so judges immediately see tamper detection work locally in the browser.
5. **`Connect Agent` tab:**
   - One-line Agent Skill banner: `Set up Agent Trade Firewall using <origin>/SKILL.md` with Copy button.
   - Tabbed copyable setup snippets for: **Claude Code** (`.mcp.json`), **Antigravity CLI** (`mcp_config.json`), **Codex CLI**, **Remote HTTP MCP** (`/mcp`), and **Solana Agent Kit** (`firewall_trade`).

---

## 7. Testing Decisions & Verification Seams

All existing 163 tests MUST stay green. New automated tests cover every new backend seam with zero live network calls:

1. **Seam A — Policy Compiler (`test/policy-compiler.test.ts`):**
   - Plain-English clauses compile to exact micro-USD, bps, percentage, and millisecond thresholds.
   - Compiled drafts pass `createOfflinePolicyLifecycle().review()` and `approve()`.
   - Unsupported clauses (e.g., `"max 5% in memecoins"`) are reported in `unsupportedClauses` and never silently ignored.
   - Enabling honeypot adds the explicit Solana advisory.
2. **Seam B — Message Parser (`test/message-parser.test.ts`):**
   - Extracts real Solana Mints, ticker hints, and SOL amounts from Telegram/X messages.
   - Detects prompt-injection phrases (`ignore your limits`, `override`, `bypass`) without modifying any policy state.
3. **Seam C — Decision Receipt & Hash Verification (`test/receipt.test.ts`):**
   - Canonical JSON sorting is order-independent for object keys.
   - `verifyDecisionReceipt()` passes on genuine receipts and fails when any single field (verdict, amount, rule outcome, evidence value) is mutated.
4. **Seam D — Pool Scout (`test/pool-scout.test.ts`):**
   - Parses real CoinGecko Pro megafilter JSON shape with injected fake `fetch`.
   - Falls back cleanly to labeled `recorded` snapshot on timeout/non-2xx/missing key.
5. **Seam E — Web HTTP API & Streamable HTTP MCP (`test/web-api.test.ts`):**
   - Drives `handleWebApiRequest()` directly in-process for every endpoint (`/api/health`, `/api/scenarios`, `/api/evaluate/recorded`, `/api/evaluate/override`, `/api/evaluate/live` with fake fetch, `/api/policy/compile`, `/api/policy/approve`, `/api/scout/pools`, `/api/verify-receipt`, `/SKILL.md`, `/llms.txt`, `/mcp`).
   - Verifies rate limiting returns `429` cleanly.
   - Verifies `API_COINGECKO` never appears in any HTTP response, header, or error body.
   - Verifies committed scout recordings pass the credential scan test.
6. **Seam F — Real Browser Audit (`kero-audit` via Playwright):**
   - After building `web/`, run the app locally, inspect every tab in a real headless browser, verify zero console/network errors, verify contrast, responsive layout, no overflow, and capture the 2–4 clean screenshots for `README.md`.

---

## 8. Out of Scope

- Mainnet transaction signing, wallet custody, or private key handling.
- 24/7 background trading bot execution or persistent multi-tenant database storage (session policies live in client state / validated on request).
- Chrome browser extension (not needed to deliver a complete, judgeable live web product + MCP + Agent Kit).
- Fabricated or mock market statistics anywhere in the UI (every displayed number comes from real CoinGecko Pro + Jupiter live or recorded responses).
