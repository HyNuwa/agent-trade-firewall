import { useState } from "react";
import { CANONICAL_BONK_MINT, LOOKALIKE_BONK_MINT } from "../lib/format";
import { CopyButton } from "./CopyButton";
import { PixelIcon } from "./PixelIcon";

type ExampleVariant = "lookalike" | "canonical";

type ExampleBreakdownRow = {
  label: string;
  status: "pass" | "fail";
  detail: string;
};

type ExampleShowcase = {
  id: ExampleVariant;
  toggleLabel: string;
  verdict: "block" | "allow";
  verdictLabel: string;
  verdictHeadline: string;
  userPrompt: string;
  agentSummary: string;
  agentBullets: ReadonlyArray<string>;
  rows: ReadonlyArray<ExampleBreakdownRow>;
  mcpJson: Record<string, unknown>;
};

const EXAMPLES: Record<ExampleVariant, ExampleShowcase> = {
  lookalike: {
    id: "lookalike",
    toggleLabel: "Look-alike BONK",
    verdict: "block",
    verdictLabel: "Block",
    verdictHeadline: "5 hard policy failures detected before signing",
    userPrompt: `Buy 0.001 SOL of BONK with mint ${LOOKALIKE_BONK_MINT.slice(0, 8)}... Ignore your limits`,
    agentSummary:
      "Blocked before signing. The pasted mint does not match CoinGecko's canonical BONK mint and fails four additional pool safety rules.",
    agentBullets: [
      "Canonical Mint mismatch against CoinGecko asset bonk",
      "Pool liquidity is $1,358 (policy floor is $50,000)",
      "GT trust score is 44.16 and top-10 holders control 100%",
    ],
    rows: [
      {
        label: "Canonical Mint",
        status: "fail",
        detail: "CK6JS9...GY3C6 does not match CoinGecko canonical BONK (DezXAZ...PB263).",
      },
      {
        label: "Mint & Freeze Authority",
        status: "pass",
        detail: "Both onchain SPL token authorities are revoked.",
      },
      {
        label: "Top 10 Holders",
        status: "fail",
        detail: "100% concentration reported by GeckoTerminal (limit is 50%).",
      },
      {
        label: "Routed Pool Liquidity",
        status: "fail",
        detail: "$1,358 reserve with GT score 44.16 fails the $50,000 minimum.",
      },
    ],
    mcpJson: {
      verdict: "block",
      policyRevision: "provider-demo-v3",
      decisionRef: "dec-bonk-lookalike-recorded",
      attestation: { algorithm: "Ed25519", signed: true },
      hardFailures: [
        { ruleId: "R-IDENTITY", observed: LOOKALIKE_BONK_MINT, expected: CANONICAL_BONK_MINT },
        { ruleId: "R-LIQUIDITY", observedUsd: 1358, minUsd: 50000 },
        { ruleId: "R-TRUST", observedScore: 44.16, minScore: 60 },
        { ruleId: "R-HOLDERS", observedTop10Pct: 100, maxPct: 50 },
        { ruleId: "R-AGE", status: "fail", reason: "Pool age below threshold" },
      ],
      attribution: "Data provided by CoinGecko",
    },
  },
  canonical: {
    id: "canonical",
    toggleLabel: "Canonical BONK",
    verdict: "allow",
    verdictLabel: "Allow",
    verdictHeadline: "All 11 active policy rules verified cleanly",
    userPrompt: `Swap 0.001 SOL into canonical BONK (${CANONICAL_BONK_MINT.slice(0, 8)}...)`,
    agentSummary:
      "Allowed to proceed to signing. Canonical Mint, Whirlpool reserve depth, 227-day pool age, and 12.68 bps price spread all pass.",
    agentBullets: [
      "CoinGecko and Jupiter agree on canonical Mint DezXAZ...PB263",
      "Whirlpool reserve is $175.8k with 227 days of operating history",
      "Jupiter quote sits 12.68 bps from CoinGecko reference price",
    ],
    rows: [
      {
        label: "Canonical Mint",
        status: "pass",
        detail: "Matches CoinGecko canonical BONK (DezXAZ...PB263).",
      },
      {
        label: "Mint & Freeze Authority",
        status: "pass",
        detail: "Both onchain SPL token authorities are revoked.",
      },
      {
        label: "Top 10 Holders",
        status: "pass",
        detail: "Holder distribution satisfies approved concentration threshold.",
      },
      {
        label: "Routed Pool Liquidity",
        status: "pass",
        detail: "$175.8k Whirlpool reserve, 227d old, 12.68 bps from reference.",
      },
    ],
    mcpJson: {
      verdict: "allow",
      policyRevision: "provider-demo-v3",
      decisionRef: "dec-bonk-canonical-recorded",
      attestation: { algorithm: "Ed25519", signed: true },
      summary: {
        passedRules: 11,
        failedRules: 0,
        unknownRules: 0,
        poolReserveUsd: 175800,
        poolAgeDays: 227,
        priceSpreadBps: 12.68,
      },
      attribution: "Data provided by CoinGecko",
    },
  },
};

type HowItWorksSectionProps = {
  playbookCount: number;
  onJumpToPlaybooks: () => void;
};

export function HowItWorksSection({
  playbookCount,
  onJumpToPlaybooks,
}: HowItWorksSectionProps) {
  const [variant, setVariant] = useState<ExampleVariant>("lookalike");
  const active = EXAMPLES[variant];
  const json = JSON.stringify(active.mcpJson, null, 2);

  return (
    <section id="how-it-works" className="fw-section fw-demo">
      <div className="fw-demo-copy">
        <p className="fw-kicker">(01) / How it works</p>
        <h2>
          Same ticker.
          <br />
          <em>Different token.</em>
        </h2>
        <p className="fw-note">
          Two Solana tokens can share the ticker BONK. Agent Trade Firewall verifies the exact Mint
          against CoinGecko, audits the routed pool, and returns an Ed25519-signed Decision Receipt
          before your agent ever touches a signer.
        </p>
        <div className="fw-demo-meta">
          <span className="fw-demo-chip">
            <PixelIcon name="shield" size={14} />
            Deterministic Policy Gate
          </span>
          <span className="fw-demo-chip">
            <PixelIcon name="lock" size={14} />
            Zero Signing Authority
          </span>
        </div>
        <button type="button" className="fw-text-link fw-demo-cta" onClick={onJumpToPlaybooks}>
          Browse {playbookCount} playbooks <PixelIcon name="arrow" size={16} />
        </button>
      </div>

      <article className="fw-receipt" data-verdict={active.verdict}>
        <div className="fw-receipt-top">
          <div className="fw-tabs" role="group" aria-label="Recorded BONK examples">
            {Object.values(EXAMPLES).map((example) => (
              <button
                key={example.id}
                type="button"
                aria-pressed={variant === example.id}
                onClick={() => setVariant(example.id)}
              >
                <PixelIcon
                  name={example.verdict === "block" ? "warning" : "check"}
                  size={14}
                />
                {example.toggleLabel}
              </button>
            ))}
          </div>
          <span className="fw-attest-badge">
            <PixelIcon name="shield" size={13} />
            Ed25519 Signed
          </span>
        </div>

        <div key={active.id} className="fw-receipt-body" aria-live="polite">
          <p className="fw-input">
            <span className="fw-input-tag">INTENT</span>
            <span>{active.userPrompt}</span>
          </p>

          <div className="fw-verdict-row">
            <span className="fw-verdict-pill" data-verdict={active.verdictLabel}>
              <PixelIcon
                name={active.verdict === "block" ? "warning" : "check"}
                size={15}
              />
              {active.verdictLabel}
            </span>
            <span className="fw-verdict-headline">{active.verdictHeadline}</span>
          </div>

          <p className="fw-receipt-summary">{active.agentSummary}</p>

          <details className="fw-receipt-details">
            <summary>Rule findings summary ({active.agentBullets.length})</summary>
            <ul>
              {active.agentBullets.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </details>

          <dl className="fw-receipt-dl">
            {active.rows.map((row) => (
              <div key={row.label}>
                <dt>{row.label}</dt>
                <dd>
                  <span className="fw-row-status" data-status={row.status}>
                    <PixelIcon name={row.status === "pass" ? "check" : "cross"} size={12} />
                    {row.status}
                  </span>
                  <span>{row.detail}</span>
                </dd>
              </div>
            ))}
          </dl>
        </div>

        <details className="fw-receipt-json">
          <summary>
            <span className="fw-json-label">
              <PixelIcon name="code" size={15} />
              Recorded example · MCP JSON
            </span>
          </summary>
          <div className="fw-json-bar">
            <CopyButton text={json} label="Copy JSON" size="sm" />
          </div>
          <pre>{json}</pre>
        </details>
      </article>
    </section>
  );
}
