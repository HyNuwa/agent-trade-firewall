import { useEffect, useState } from "react";
import {
  ArrowSquareOut,
  CheckCircle,
  Cpu,
  FileMagnifyingGlass,
  Key,
  SealCheck,
  ShieldSlash,
  WarningOctagon,
} from "@phosphor-icons/react";
import type {
  AttestationMetadata,
  DecisionReceipt,
  ServerReceiptVerifyResponse,
} from "../types";
import { evaluateRecordedScenario, verifyReceiptOnServer } from "../lib/api";
import {
  tamperReceiptJsonString,
  verifyReceiptInBrowser,
  type LocalReceiptVerification,
} from "../lib/receipt-verify";
import { CopyButton } from "./CopyButton";

type VerifyReceiptTabProps = {
  initialReceipt: DecisionReceipt | null;
  lastReceipt: DecisionReceipt | null;
  attestation: AttestationMetadata | null;
};

export function VerifyReceiptTab({
  initialReceipt,
  lastReceipt,
  attestation,
}: VerifyReceiptTabProps) {
  const [rawJson, setRawJson] = useState<string>(() =>
    initialReceipt ? JSON.stringify(initialReceipt, null, 2) : "",
  );
  const [parseError, setParseError] = useState<string | null>(null);
  const [localResult, setLocalResult] = useState<LocalReceiptVerification | null>(null);
  const [serverResult, setServerResult] = useState<ServerReceiptVerifyResponse | null>(null);
  const [loadingSample, setLoadingSample] = useState(false);
  const [verifyingServer, setVerifyingServer] = useState(false);

  // Sync if user clicks "Verify Receipt" from VerdictCard
  useEffect(() => {
    if (initialReceipt) {
      setRawJson(JSON.stringify(initialReceipt, null, 2));
    }
  }, [initialReceipt]);

  // Auto-load sample BONK receipt if empty on first visit
  useEffect(() => {
    if (rawJson.trim()) return;
    if (lastReceipt) {
      setRawJson(JSON.stringify(lastReceipt, null, 2));
      return;
    }
    void handleLoadSample();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-verify locally in browser (Web Crypto SHA-256) + parity check Ed25519 on server whenever JSON changes
  useEffect(() => {
    const trimmed = rawJson.trim();
    if (!trimmed) {
      setParseError(null);
      setLocalResult(null);
      setServerResult(null);
      return;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
      setParseError(null);
    } catch (err) {
      setParseError(err instanceof Error ? err.message : "Invalid JSON syntax.");
      setLocalResult(null);
      setServerResult(null);
      return;
    }

    let cancelled = false;
    void (async () => {
      const local = await verifyReceiptInBrowser(parsed);
      if (cancelled) return;
      setLocalResult(local);

      setVerifyingServer(true);
      try {
        const srv = await verifyReceiptOnServer(parsed);
        if (!cancelled) setServerResult(srv);
      } catch {
        if (!cancelled) setServerResult(null);
      } finally {
        if (!cancelled) setVerifyingServer(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [rawJson]);

  async function handleLoadSample() {
    setLoadingSample(true);
    try {
      const res = await evaluateRecordedScenario("lookalike");
      setRawJson(JSON.stringify(res.receipt, null, 2));
    } finally {
      setLoadingSample(false);
    }
  }

  function handleLoadLast() {
    if (!lastReceipt) return;
    setRawJson(JSON.stringify(lastReceipt, null, 2));
  }

  function handleSimulateTamper() {
    const mutated = tamperReceiptJsonString(rawJson);
    if (mutated) {
      setRawJson(mutated);
    }
  }

  const isVerified =
    localResult?.hashValid === true &&
    (serverResult ? serverResult.signatureValid !== false : true);
  const isTampered = localResult !== null && !localResult.hashValid;

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            Zero-Trust Receipt Verifier
          </h1>
          <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
            Recomputes canonical sorted-key SHA-256 locally in your browser using the Web Crypto API and verifies the Ed25519 attestation signature.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!lastReceipt}
            onClick={handleLoadLast}
            className="px-3 py-1.5 rounded-md text-xs font-medium bg-[var(--bg-interactive)] hover:bg-[var(--bg-interactive-hover)] disabled:opacity-45 disabled:cursor-not-allowed text-[var(--text-primary)] border border-[var(--border-subtle)] whitespace-nowrap transition-[background-color,transform] duration-150 active:scale-[0.98] cursor-pointer"
          >
            Load Last Evaluation
          </button>

          <button
            type="button"
            disabled={loadingSample}
            onClick={() => void handleLoadSample()}
            className="px-3 py-1.5 rounded-md text-xs font-medium bg-[var(--bg-interactive)] hover:bg-[var(--bg-interactive-hover)] disabled:opacity-45 text-[var(--text-primary)] border border-[var(--border-subtle)] whitespace-nowrap transition-[background-color,transform] duration-150 active:scale-[0.98] cursor-pointer"
          >
            {loadingSample ? "Loading..." : "Load Sample BONK Block Receipt"}
          </button>

          <button
            type="button"
            disabled={!localResult}
            onClick={handleSimulateTamper}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-[var(--verdict-block-surface)] hover:bg-[var(--verdict-block)]/25 disabled:opacity-45 disabled:cursor-not-allowed text-[var(--verdict-block-text)] border border-[var(--verdict-block-border)] whitespace-nowrap transition-[background-color,transform] duration-150 active:scale-[0.98] cursor-pointer"
          >
            <WarningOctagon size={14} weight="regular" />
            <span>Simulate 1-Byte Tamper (BLOCK → ALLOW)</span>
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Receipt JSON Input */}
        <section className="lg:col-span-6 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="receipt-json-textarea" className="text-sm font-semibold text-[var(--text-primary)]">
              Decision Receipt JSON
            </label>
            <div className="flex items-center gap-2">
              <CopyButton text={rawJson} label="Copy JSON" />
              <button
                type="button"
                onClick={() => setRawJson("")}
                className="px-2.5 py-1.5 rounded-md text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-interactive)] transition-colors duration-150 cursor-pointer"
              >
                Clear
              </button>
            </div>
          </div>

          <textarea
            id="receipt-json-textarea"
            rows={19}
            value={rawJson}
            onChange={(e) => setRawJson(e.target.value)}
            placeholder="Paste any DecisionReceipt JSON exported from the Firewall UI, CLI, or MCP..."
            spellCheck={false}
            className="w-full rounded-md bg-[var(--bg-code)] border border-[var(--border-subtle)] focus:border-[var(--accent-emerald)] p-3.5 text-xs font-mono text-[var(--text-primary)] placeholder:text-[var(--text-muted)] leading-relaxed resize-y"
          />

          {parseError ? (
            <p role="alert" className="text-xs font-mono text-[var(--verdict-block-text)]">
              JSON parse error: {parseError}
            </p>
          ) : null}
        </section>

        {/* Right: Cryptographic Verification Output */}
        <section className="lg:col-span-6 space-y-4">
          {localResult ? (
            <div
              key={`${localResult.computedHash ?? "err"}-${localResult.hashValid}`}
              className={`verdict-reveal rounded-lg border bg-[var(--bg-surface)] overflow-hidden ${
                isVerified
                  ? "border-[var(--accent-emerald-border)]"
                  : "border-[var(--verdict-block-border)]"
              }`}
            >
              {/* Status Banner */}
              <div
                className={`p-5 border-b border-[var(--border-subtle)] ${
                  isVerified
                    ? "bg-[var(--accent-emerald-surface)]"
                    : "bg-[var(--verdict-block-surface)]"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5">
                    {isVerified ? (
                      <CheckCircle size={24} weight="regular" className="text-[var(--accent-emerald)] shrink-0" />
                    ) : (
                      <ShieldSlash size={24} weight="regular" className="text-[var(--verdict-block)] shrink-0" />
                    )}
                    <span
                      className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-mono font-bold ${
                        isVerified
                          ? "bg-[var(--accent-emerald)] text-[var(--text-on-accent)]"
                          : "bg-[var(--verdict-block)] text-white"
                      }`}
                    >
                      {isVerified
                        ? "CRYPTOGRAPHICALLY VERIFIED"
                        : isTampered
                          ? "HASH MISMATCH — TAMPERED"
                          : "INVALID RECEIPT"}
                    </span>
                  </div>

                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-mono bg-[var(--bg-canvas)]/70 border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                    <Cpu size={13} weight="regular" className="text-[var(--accent-emerald)]" />
                    <span>Browser Web Crypto API</span>
                  </span>
                </div>

                <p className="mt-2.5 text-sm text-[var(--text-primary)] leading-relaxed">
                  {localResult.reason}
                </p>
              </div>

              {/* Side-by-Side SHA-256 Digests */}
              <div className="p-5 space-y-4">
                <div className="grid grid-cols-1 gap-3">
                  <div className="space-y-1">
                    <span className="text-xs font-medium text-[var(--text-secondary)] block">
                      Claimed SHA-256 (from receiptHash)
                    </span>
                    <div className="font-mono text-xs tabular-nums break-all bg-[var(--bg-code)] border border-[var(--border-subtle)] rounded-md px-3 py-2 text-[var(--text-primary)]">
                      {localResult.claimedHash ?? "Missing"}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <span className="text-xs font-medium text-[var(--text-secondary)] block">
                      Recomputed Browser SHA-256 (crypto.subtle.digest)
                    </span>
                    <div
                      className={`font-mono text-xs tabular-nums break-all bg-[var(--bg-code)] border rounded-md px-3 py-2 ${
                        localResult.hashValid
                          ? "border-[var(--accent-emerald-border)] text-[var(--accent-emerald)]"
                          : "border-[var(--verdict-block-border)] text-[var(--verdict-block-text)]"
                      }`}
                    >
                      {localResult.computedHash ?? "Cannot compute"}
                    </div>
                  </div>
                </div>

                {/* Ed25519 Attestation Status */}
                <div className="pt-3 border-t border-[var(--border-divider)] space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[var(--text-primary)] flex items-center gap-1.5">
                      <SealCheck size={15} weight="regular" className="text-[var(--accent-emerald)]" />
                      <span>Ed25519 Attestation Signature</span>
                    </span>
                    {verifyingServer ? (
                      <span className="text-xs font-mono text-[var(--text-muted)]">Checking...</span>
                    ) : serverResult?.signatureValid === true ? (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-mono bg-[var(--accent-emerald-surface)] text-[var(--accent-emerald)] border border-[var(--accent-emerald-border)]">
                        Ed25519 Signature Valid
                      </span>
                    ) : serverResult?.signatureValid === false ? (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-mono bg-[var(--verdict-block-surface)] text-[var(--verdict-block-text)] border border-[var(--verdict-block-border)]">
                        Signature Invalid
                      </span>
                    ) : localResult.hasAttestation ? (
                      <span className="text-xs font-mono text-[var(--text-secondary)]">
                        Present (key {localResult.attestationKeyId ?? "unknown"})
                      </span>
                    ) : (
                      <span className="text-xs font-mono text-[var(--text-muted)]">Unsigned receipt</span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
                    <span className="font-mono">
                      Key ID: {localResult.attestationKeyId ?? attestation?.keyId ?? "N/A"}
                    </span>
                    <a
                      href="/.well-known/firewall-attestation.json"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--accent-emerald)] hover:underline"
                    >
                      <span>/.well-known/firewall-attestation.json</span>
                      <ArrowSquareOut size={12} weight="regular" />
                    </a>
                  </div>
                </div>

                {/* Metadata Grid */}
                <dl className="pt-3 border-t border-[var(--border-divider)] grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <dt className="text-[var(--text-muted)]">Policy Revision</dt>
                    <dd className="mt-0.5 font-mono text-[var(--text-primary)]">
                      {localResult.policyRevision ?? "Unknown"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--text-muted)]">Verdict & Mode</dt>
                    <dd className="mt-0.5 font-mono text-[var(--text-primary)]">
                      {(localResult.verdict ?? "unknown").toUpperCase()} ({localResult.mode ?? "unknown"})
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--text-muted)]">Rules & Observations</dt>
                    <dd className="mt-0.5 font-mono tabular-nums text-[var(--text-primary)]">
                      {localResult.ruleCount} rules, {localResult.evidenceCount} evidence items
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--text-muted)]">Decision Ref</dt>
                    <dd className="mt-0.5 font-mono tabular-nums text-[var(--text-primary)] truncate">
                      {localResult.decisionRef ?? "Missing"}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center">
              <FileMagnifyingGlass size={30} weight="regular" className="mx-auto text-[var(--text-muted)]" />
              <p className="mt-2.5 text-sm text-[var(--text-secondary)]">
                Paste a Decision Receipt JSON or load a sample receipt to verify its integrity locally.
              </p>
            </div>
          )}

          {/* Published Server Attestation Key Box */}
          {attestation ? (
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-[var(--text-primary)] flex items-center gap-1.5">
                  <Key size={14} weight="regular" className="text-[var(--accent-emerald)]" />
                  <span>Published Server Attestation Public Key ({attestation.keyId})</span>
                </span>
                <CopyButton text={attestation.publicKeyPem} label="Copy PEM" />
              </div>
              <pre className="font-mono text-[11px] text-[var(--text-muted)] bg-[var(--bg-code)] border border-[var(--border-subtle)] rounded-md p-2.5 overflow-x-auto">
                {attestation.publicKeyPem}
              </pre>
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}
