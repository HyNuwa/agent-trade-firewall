import {
  ArrowLeft,
  Binoculars,
  Broadcast,
  Database,
  FileMagnifyingGlass,
  PlugsConnected,
  ShieldCheck,
  SlidersHorizontal,
} from "@phosphor-icons/react";
import type { WorkspaceTab } from "../types";

type TopNavProps = {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  onBackToOverview?: () => void;
  activePolicyRevision: string;
  isCustomPolicy: boolean;
  liveAvailable: boolean;
  healthLoaded: boolean;
};

const NAV_ITEMS: ReadonlyArray<{
  id: WorkspaceTab;
  label: string;
  icon: typeof ShieldCheck;
}> = [
  { id: "firewall", label: "Firewall", icon: ShieldCheck },
  { id: "policy", label: "Policy Studio", icon: SlidersHorizontal },
  { id: "scout", label: "Pool Scout", icon: Binoculars },
  { id: "verify", label: "Verify Receipt", icon: FileMagnifyingGlass },
  { id: "connect", label: "Connect Agent", icon: PlugsConnected },
];

export function TopNav({
  activeTab,
  onSelectTab,
  onBackToOverview,
  activePolicyRevision,
  isCustomPolicy,
  liveAvailable,
  healthLoaded,
}: TopNavProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/95 backdrop-blur-sm">
      <div className="max-w-[1320px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 shrink-0 min-w-0">
          {onBackToOverview ? (
            <button
              type="button"
              onClick={onBackToOverview}
              aria-label="Back to Overview landing page"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-interactive)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap cursor-pointer"
            >
              <ArrowLeft size={14} weight="regular" />
              <span>Overview</span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => onSelectTab("firewall")}
            className="flex items-center gap-2.5 text-left shrink-0 cursor-pointer rounded-md py-1"
          >
            <span className="flex items-center justify-center w-8 h-8 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-1">
              <img
                src="/mako/logos/mako.webp"
                alt=""
                aria-hidden="true"
                className="h-full w-auto object-contain"
              />
            </span>
            <span className="font-semibold text-[15px] tracking-tight text-[var(--text-primary)] whitespace-nowrap hidden sm:inline">
              Mako
            </span>
          </button>
        </div>

        <nav aria-label="Primary workspaces" className="hidden lg:flex items-center gap-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? "page" : undefined}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium whitespace-nowrap transition-[background-color,color,border-color,transform] duration-150 active:scale-[0.98] cursor-pointer ${
                  isActive
                    ? "bg-[var(--bg-interactive)] text-[var(--text-primary)] border border-[var(--border-strong)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] border border-transparent"
                }`}
              >
                <Icon
                  size={16}
                  weight="regular"
                  className={isActive ? "text-[var(--accent-emerald)]" : "text-[var(--text-muted)]"}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onSelectTab("policy")}
            title="Active Approved Policy revision. Click to edit in Policy Studio."
            className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-mono tabular-nums border transition-[background-color,border-color] duration-150 cursor-pointer ${
              isCustomPolicy
                ? "bg-[var(--accent-emerald-surface)] border-[var(--accent-emerald-border)] text-[var(--accent-emerald)]"
                : "bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]"
            }`}
          >
            <SlidersHorizontal size={12} weight="regular" />
            <span className="max-w-[170px] truncate">{activePolicyRevision}</span>
          </button>

          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-mono font-medium border ${
              !healthLoaded
                ? "bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-muted)]"
                : liveAvailable
                  ? "bg-[var(--accent-emerald-surface)] border-[var(--accent-emerald-border)] text-[var(--accent-emerald)]"
                  : "bg-[var(--provenance-recorded-surface)] border-[var(--provenance-recorded-border)] text-[var(--provenance-recorded-text)]"
            }`}
            title={
              liveAvailable
                ? "Live CoinGecko Pro and Jupiter V2 checks available on server"
                : "Recorded CoinGecko Pro scenarios ready; live API key not set on server"
            }
          >
            {liveAvailable ? (
              <Broadcast size={13} weight="regular" />
            ) : (
              <Database size={13} weight="regular" />
            )}
            <span>{!healthLoaded ? "CHECKING" : liveAvailable ? "LIVE" : "RECORDED"}</span>
          </span>
        </div>
      </div>

      {/* Explicit mobile / tablet horizontal navigation strip */}
      <nav
        aria-label="Mobile workspaces"
        className="lg:hidden border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 overflow-x-auto scroll-slim"
      >
        <div className="max-w-[1320px] mx-auto px-4 py-2 flex items-center gap-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? "page" : undefined}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-[background-color,color,border-color] duration-150 cursor-pointer ${
                  isActive
                    ? "bg-[var(--bg-interactive)] text-[var(--text-primary)] border border-[var(--border-strong)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent"
                }`}
              >
                <Icon
                  size={15}
                  weight="regular"
                  className={isActive ? "text-[var(--accent-emerald)]" : "text-[var(--text-muted)]"}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </header>
  );
}
