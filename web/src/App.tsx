import { useEffect, useState } from "react";
import { SealCheck, X } from "@phosphor-icons/react";
import type {
  AttestationMetadata,
  DecisionReceipt,
  HealthResponse,
  PlaybookCatalogItem,
  PolicyDocument,
  PolicyPreset,
  ScenarioId,
  ScenarioMeta,
  ScoutedPool,
  WorkspaceTab,
} from "./types";
import {
  fetchAttestationKey,
  fetchHealth,
  fetchPlaybooks,
  fetchScenarios,
} from "./lib/api";
import {
  FALLBACK_PLAYBOOK_CATEGORIES,
  FALLBACK_PLAYBOOKS,
} from "./lib/playbooks-fallback";
import { ConnectAgentTab } from "./components/ConnectAgentTab";
import {
  FirewallTab,
  type PendingMintCheck,
  type PendingScenarioRequest,
} from "./components/FirewallTab";
import { Footer } from "./components/Footer";
import { LandingPage } from "./components/LandingPage";
import { PlaybookLab } from "./components/PlaybookLab";
import { PolicyStudioTab } from "./components/PolicyStudioTab";
import { PoolScoutTab } from "./components/PoolScoutTab";
import { TopNav } from "./components/TopNav";
import { VerifyReceiptTab } from "./components/VerifyReceiptTab";

type AppView = "landing" | "workbench" | "playbooks";

const VALID_TABS: ReadonlySet<string> = new Set<WorkspaceTab>([
  "firewall",
  "policy",
  "scout",
  "verify",
  "connect",
]);

function parseRouteFromLocation(): {
  view: AppView;
  tab: WorkspaceTab;
  sectionId: string | null;
} {
  if (typeof window === "undefined") {
    return { view: "landing", tab: "firewall", sectionId: null };
  }

  const hash = window.location.hash.replace(/^#/, "").trim();
  const pathname = window.location.pathname.replace(/\/+$/, "");

  if (hash === "playbooks") {
    return { view: "playbooks", tab: "firewall", sectionId: null };
  }

  if (pathname === "/workbench" || hash === "workbench" || hash.startsWith("workbench/")) {
    const maybeTab = hash.startsWith("workbench/") ? hash.slice("workbench/".length) : "";
    const tab: WorkspaceTab = VALID_TABS.has(maybeTab) ? (maybeTab as WorkspaceTab) : "firewall";
    return { view: "workbench", tab, sectionId: null };
  }

  if (hash) {
    return { view: "landing", tab: "firewall", sectionId: hash };
  }

  return { view: "landing", tab: "firewall", sectionId: null };
}

export function App() {
  const initialRoute = parseRouteFromLocation();

  const [view, setView] = useState<AppView>(initialRoute.view);
  useEffect(() => {
    const titles = {
      landing: "Agent Trade Firewall — Pre-Signing Solana Guard for AI Agents",
      workbench: "Workbench — Agent Trade Firewall",
      playbooks: "Playbooks — Agent Trade Firewall",
    };
    document.title = titles[view];
  }, [view]);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>(initialRoute.tab);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthLoaded, setHealthLoaded] = useState(false);
  const [scenarios, setScenarios] = useState<ScenarioMeta[]>([]);
  const [presets, setPresets] = useState<PolicyPreset[]>([]);
  const [attestation, setAttestation] = useState<AttestationMetadata | null>(null);

  // Instant static fallback catalog eliminates layout shift while /api/playbooks loads
  const [playbooks, setPlaybooks] = useState<PlaybookCatalogItem[]>(FALLBACK_PLAYBOOKS);
  const [playbookCategories, setPlaybookCategories] = useState<string[]>(
    FALLBACK_PLAYBOOK_CATEGORIES,
  );

  const [activePolicy, setActivePolicy] = useState<PolicyDocument | null>(null);
  const [isCustomPolicy, setIsCustomPolicy] = useState(false);

  const [lastReceipt, setLastReceipt] = useState<DecisionReceipt | null>(null);
  const [verifierReceipt, setVerifierReceipt] = useState<DecisionReceipt | null>(null);
  const [pendingMintCheck, setPendingMintCheck] = useState<PendingMintCheck | null>(null);
  const [pendingScenario, setPendingScenario] = useState<PendingScenarioRequest | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Sync browser hash and history navigation (Back / Forward + direct anchor links)
  useEffect(() => {
    function handleRouteChange() {
      const next = parseRouteFromLocation();
      setView(next.view);
      if (!next.sectionId) window.scrollTo(0, 0);
      if (next.view === "workbench") {
        setActiveTab(next.tab);
      } else if (next.sectionId) {
        const sectionId = next.sectionId;
        window.requestAnimationFrame(() => {
          document.getElementById(sectionId)?.scrollIntoView({ behavior: "smooth", block: "start" });
        });
      }
    }

    window.addEventListener("hashchange", handleRouteChange);
    window.addEventListener("popstate", handleRouteChange);
    return () => {
      window.removeEventListener("hashchange", handleRouteChange);
      window.removeEventListener("popstate", handleRouteChange);
    };
  }, []);

  // Scroll to section anchor on initial landing load if hash points to a section
  useEffect(() => {
    if (initialRoute.view === "landing" && initialRoute.sectionId) {
      const sectionId = initialRoute.sectionId;
      window.requestAnimationFrame(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

    void fetchPlaybooks()
      .then((res) => {
        if (cancelled) return;
        if (Array.isArray(res.playbooks) && res.playbooks.length > 0) {
          setPlaybooks(res.playbooks);
        }
        if (Array.isArray(res.categories) && res.categories.length > 0) {
          setPlaybookCategories(res.categories);
        }
      })
      .catch(() => {
        // Static fallback catalog already populates the Playbooks Explorer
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

  function handleOpenWorkbench(tab: WorkspaceTab = "firewall", scenarioId?: ScenarioId) {
    setActiveTab(tab);
    if (scenarioId) {
      setPendingScenario({ id: scenarioId, nonce: Date.now() });
    }
    setView("workbench");
    const targetHash = tab === "firewall" ? "#workbench" : `#workbench/${tab}`;
    if (window.location.hash !== targetHash) {
      window.history.pushState(null, "", targetHash);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleSelectWorkbenchTab(tab: WorkspaceTab) {
    setActiveTab(tab);
    const targetHash = tab === "firewall" ? "#workbench" : `#workbench/${tab}`;
    if (window.location.hash !== targetHash) {
      window.history.replaceState(null, "", targetHash);
    }
  }

  function handleBackToOverview() {
    setView("landing");
    window.history.pushState(null, "", "/");
    window.scrollTo({ top: 0, behavior: "smooth" });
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
    handleSelectWorkbenchTab("verify");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleCheckPoolInFirewall(pool: ScoutedPool) {
    setPendingMintCheck({
      mint: pool.baseMint,
      symbol: pool.baseSymbol,
      solAmount: "0.001",
      nonce: Date.now(),
    });
    handleSelectWorkbenchTab("firewall");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const activePolicyRevision =
    activePolicy?.revision ?? health?.demoPolicyRevision ?? "provider-demo-v3";

  if (view === "playbooks") {
    return <PlaybookLab playbooks={playbooks} />;
  }

  if (view === "landing") {
    return (
      <LandingPage
        playbooks={playbooks}
        categories={playbookCategories}
        liveAvailable={Boolean(health?.liveAvailable)}
        onOpenWorkbench={handleOpenWorkbench}
      />
    );
  }

  return (
    <div className="panel-reveal min-h-[100dvh] flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <TopNav
        activeTab={activeTab}
        onSelectTab={handleSelectWorkbenchTab}
        onBackToOverview={handleBackToOverview}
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
              <SealCheck
                size={16}
                weight="regular"
                className="text-[var(--accent-emerald)] shrink-0"
              />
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
            pendingScenario={pendingScenario}
            onConsumePendingScenario={() => setPendingScenario(null)}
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
