import { useEffect, useState } from "react";
import { SealCheck, X } from "@phosphor-icons/react";
import type {
  AttestationMetadata,
  DecisionReceipt,
  HealthResponse,
  PolicyDocument,
  PolicyPreset,
  ScenarioMeta,
  ScoutedPool,
  WorkspaceTab,
} from "./types";
import { fetchAttestationKey, fetchHealth, fetchScenarios } from "./lib/api";
import { ConnectAgentTab } from "./components/ConnectAgentTab";
import { FirewallTab, type PendingMintCheck } from "./components/FirewallTab";
import { Footer } from "./components/Footer";
import { PolicyStudioTab } from "./components/PolicyStudioTab";
import { PoolScoutTab } from "./components/PoolScoutTab";
import { TopNav } from "./components/TopNav";
import { VerifyReceiptTab } from "./components/VerifyReceiptTab";

export function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("firewall");
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthLoaded, setHealthLoaded] = useState(false);
  const [scenarios, setScenarios] = useState<ScenarioMeta[]>([]);
  const [presets, setPresets] = useState<PolicyPreset[]>([]);
  const [attestation, setAttestation] = useState<AttestationMetadata | null>(null);

  const [activePolicy, setActivePolicy] = useState<PolicyDocument | null>(null);
  const [isCustomPolicy, setIsCustomPolicy] = useState(false);

  const [lastReceipt, setLastReceipt] = useState<DecisionReceipt | null>(null);
  const [verifierReceipt, setVerifierReceipt] = useState<DecisionReceipt | null>(null);
  const [pendingMintCheck, setPendingMintCheck] = useState<PendingMintCheck | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    void fetchHealth()
      .then((res) => {
        if (cancelled) return;
        setHealth(res);
        setHealthLoaded(true);
        if (res.defaultPolicy) {
          setActivePolicy((prev) => prev ?? res.defaultPolicy);
        }
        if (res.attestation) {
          setAttestation(res.attestation);
        }
      })
      .catch(() => {
        if (!cancelled) setHealthLoaded(true);
      });

    void fetchScenarios()
      .then((res) => {
        if (cancelled) return;
        setScenarios(res.scenarios ?? []);
        setPresets(res.presets ?? []);
        if (res.defaultPolicy) {
          setActivePolicy((prev) => prev ?? res.defaultPolicy);
        }
      })
      .catch(() => {
        // Fallback scenario metadata in FirewallTab handles offline/startup races cleanly
      });

    void fetchAttestationKey()
      .then((res) => {
        if (!cancelled) setAttestation(res);
      })
      .catch(() => {
        // Optional metadata
      });

    return () => {
      cancelled = true;
    };
  }, []);

  function showToast(message: string) {
    setToastMessage(message);
    window.setTimeout(() => {
      setToastMessage((current) => (current === message ? null : current));
    }, 5000);
  }

  function handlePolicyApproved(approved: PolicyDocument, revisionHash: string) {
    setActivePolicy(approved);
    setIsCustomPolicy(true);
    showToast(
      `Approved Policy "${approved.revision}" (${revisionHash.slice(0, 10)}) is now active across Firewall and Pool Scout.`,
    );
  }

  function handleOpenVerifierWithReceipt(receipt: DecisionReceipt) {
    setLastReceipt(receipt);
    setVerifierReceipt(receipt);
    setActiveTab("verify");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleCheckPoolInFirewall(pool: ScoutedPool) {
    setPendingMintCheck({
      mint: pool.baseMint,
      symbol: pool.baseSymbol,
      solAmount: "0.001",
      nonce: Date.now(),
    });
    setActiveTab("firewall");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const activePolicyRevision =
    activePolicy?.revision ?? health?.demoPolicyRevision ?? "provider-demo-v3";

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <TopNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        activePolicyRevision={activePolicyRevision}
        isCustomPolicy={isCustomPolicy}
        liveAvailable={Boolean(health?.liveAvailable)}
        healthLoaded={healthLoaded}
      />

      {toastMessage ? (
        <div className="max-w-[1320px] w-full mx-auto px-4 sm:px-6 pt-4">
          <div
            role="status"
            className="verdict-reveal rounded-lg border border-[var(--accent-emerald-border)] bg-[var(--accent-emerald-surface)] px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-[var(--text-primary)]"
          >
            <div className="flex items-center gap-2">
              <SealCheck size={16} weight="regular" className="text-[var(--accent-emerald)] shrink-0" />
              <span>{toastMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setToastMessage(null)}
              aria-label="Dismiss notification"
              className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] p-1 rounded-md cursor-pointer"
            >
              <X size={14} weight="regular" />
            </button>
          </div>
        </div>
      ) : null}

      <main className="flex-1 max-w-[1320px] w-full mx-auto px-4 sm:px-6 pt-6">
        <div className={activeTab === "firewall" ? "block" : "hidden"}>
          <FirewallTab
            scenarios={scenarios}
            activePolicy={activePolicy}
            isCustomPolicy={isCustomPolicy}
            liveAvailable={Boolean(health?.liveAvailable)}
            pendingMintCheck={pendingMintCheck}
            onConsumePendingMintCheck={() => setPendingMintCheck(null)}
            onReceiptProduced={(receipt) => setLastReceipt(receipt)}
            onOpenVerifierWithReceipt={handleOpenVerifierWithReceipt}
          />
        </div>

        {activeTab === "policy" ? (
          <PolicyStudioTab
            presets={presets}
            activePolicy={activePolicy}
            onPolicyApproved={handlePolicyApproved}
          />
        ) : null}

        {activeTab === "scout" ? (
          <PoolScoutTab
            activePolicyRevision={activePolicyRevision}
            onCheckPoolInFirewall={handleCheckPoolInFirewall}
          />
        ) : null}

        {activeTab === "verify" ? (
          <VerifyReceiptTab
            initialReceipt={verifierReceipt}
            lastReceipt={lastReceipt}
            attestation={attestation}
          />
        ) : null}

        {activeTab === "connect" ? <ConnectAgentTab /> : null}
      </main>

      <Footer />
    </div>
  );
}
