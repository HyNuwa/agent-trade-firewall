import { useMemo, useState } from "react";
import {
  ArrowRight,
  Binoculars,
  MagnifyingGlass,
  ShieldWarning,
  X,
} from "@phosphor-icons/react";
import type { PlaybookCatalogItem, ScenarioId, WorkspaceTab } from "../types";
import { CopyButton } from "./CopyButton";

type PlaybooksSectionProps = {
  playbooks: PlaybookCatalogItem[];
  categories: string[];
  onTryPlaybook: (tab: WorkspaceTab, scenarioId?: ScenarioId) => void;
  onReplayAttack: () => void;
  onOpenPoolScout: () => void;
};

function scenarioForPlaybook(playbook: PlaybookCatalogItem): ScenarioId | undefined {
  if (playbook.workbenchTab !== "firewall") return undefined;
  const key = `${playbook.id} ${playbook.toolName}`.toLowerCase();
  if (key.includes("call") || key.includes("override") || key.includes("injection")) {
    return "override";
  }
  if (key.includes("launch") || key.includes("rug") || key.includes("young")) {
    return "young";
  }
  if (key.includes("exit") || key.includes("liquidity") || key.includes("unindexed")) {
    return "unindexed";
  }
  if (key.includes("safety") || key.includes("spoof") || key.includes("lookalike")) {
    return "lookalike";
  }
  return "healthy";
}

export function PlaybooksSection({
  playbooks,
  categories,
  onTryPlaybook,
  onReplayAttack,
  onOpenPoolScout,
}: PlaybooksSectionProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [query, setQuery] = useState("");

  const categoryList = useMemo(() => {
    const unique = new Set<string>();
    for (const c of categories) {
      if (c && c !== "All") unique.add(c);
    }
    for (const item of playbooks) {
      if (item.category) unique.add(item.category);
    }
    return ["All", ...Array.from(unique)];
  }, [categories, playbooks]);

  const filteredPlaybooks = useMemo(() => {
    const q = query.trim().toLowerCase();
    return playbooks.filter((item) => {
      if (selectedCategory !== "All" && item.category !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.toolName.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.question.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.sources.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [playbooks, selectedCategory, query]);

  return (
    <section id="playbooks" className="scroll-mt-24 py-16 sm:py-20">
      {/* Section editorial divider */}
      <div className="flex items-center justify-between gap-4 pb-4 border-b border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
        <div className="flex items-center gap-3">
          <span className="font-mono text-[var(--accent-neon)]">02</span>
          <span className="text-[var(--text-secondary)] font-medium">What your agent can run</span>
        </div>
        <span className="font-mono tabular-nums">{playbooks.length} Playbooks</span>
      </div>

      {/* Headline + Search & Filter Controls */}
      <div className="mt-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="max-w-xl">
          <h2 className="display-head text-3xl sm:text-4xl font-bold tracking-[-0.025em] text-[var(--text-primary)] leading-[1.1]">
            Ready-to-run Solana safety playbooks.
          </h2>
          <p className="mt-3 text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
            Each playbook exposes a typed MCP tool backed by named providers. Copy a prompt for your
            assistant or launch it directly in the Workbench.
          </p>
        </div>

        <div className="w-full lg:w-80">
          <label htmlFor="playbook-search" className="sr-only">
            Search playbooks
          </label>
          <div className="relative">
            <MagnifyingGlass
              size={16}
              weight="regular"
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none"
            />
            <input
              id="playbook-search"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search playbooks, tools, or sources"
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] pl-9 pr-8 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-emerald-border)]"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] p-0.5 rounded cursor-pointer"
              >
                <X size={14} weight="regular" />
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {/* Category Filter Pills */}
      <div
        role="tablist"
        aria-label="Filter playbooks by category"
        className="mt-6 flex flex-wrap items-center gap-2"
      >
        {categoryList.map((category) => {
          const isActive = selectedCategory === category;
          const count =
            category === "All"
              ? playbooks.length
              : playbooks.filter((p) => p.category === category).length;
          return (
            <button
              key={category}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setSelectedCategory(category)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border cursor-pointer ${
                isActive
                  ? "bg-[var(--accent-emerald-surface)] border-[var(--accent-emerald-border)] text-[var(--accent-neon)]"
                  : "bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]"
              }`}
            >
              <span>{category}</span>
              <span className="font-mono text-[11px] opacity-80 tabular-nums">({count})</span>
            </button>
          );
        })}
      </div>

      {/* Playbook Architectural Cards Grid */}
      {filteredPlaybooks.length === 0 ? (
        <div className="mt-8 arch-frame rounded-xl p-8 text-center">
          <p className="text-sm font-medium text-[var(--text-primary)]">
            No playbooks match &ldquo;{query}&rdquo;.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setSelectedCategory("All");
            }}
            className="mt-3 px-3.5 py-1.5 rounded-md bg-[var(--bg-interactive)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-interactive-hover)] cursor-pointer"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div
          key={`${selectedCategory}-${query}`}
          className="panel-reveal mt-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
        >
          {filteredPlaybooks.map((item) => (
            <article
              key={item.id}
              className="arch-frame hover-lift rounded-lg p-5 flex flex-col justify-between gap-4"
            >
              <div>
                {/* Top row: source badges + cost */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {item.sources.map((source) => (
                      <span
                        key={source}
                        className="px-2 py-0.5 rounded text-[11px] font-medium bg-[var(--bg-code)] text-[var(--text-secondary)] border border-[var(--border-divider)]"
                      >
                        {source}
                      </span>
                    ))}
                  </div>
                  <span className="text-xs font-mono text-[var(--accent-neon)] shrink-0">
                    {item.cost}
                  </span>
                </div>

                {/* Title & tool identifier */}
                <h3 className="mt-3.5 text-base font-semibold text-[var(--text-primary)] leading-snug">
                  {item.name}
                </h3>
                <p className="mt-1 font-mono text-[11px] text-[var(--text-muted)]">
                  {item.toolName}
                </p>

                {/* Question & plain-English summary */}
                <p className="mt-2.5 text-xs font-medium text-[var(--text-primary)]">
                  {item.question}
                </p>
                <p className="mt-1.5 text-xs text-[var(--text-secondary)] leading-relaxed">
                  {item.summary}
                </p>
              </div>

              {/* Card actions */}
              <div className="pt-3.5 border-t border-[var(--border-divider)] flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onTryPlaybook(item.workbenchTab, scenarioForPlaybook(item))}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent-neon)] hover:text-[var(--accent-emerald-hover)] cursor-pointer"
                >
                  <span>Try in Workbench</span>
                  <ArrowRight size={14} weight="regular" />
                </button>

                <CopyButton
                  text={item.samplePrompt}
                  label="Copy prompt"
                  copiedLabel="Copied"
                  size="sm"
                  variant="subtle"
                  ariaLabel={`Copy sample prompt for ${item.name}`}
                />
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Featured Investigation Banner */}
      <div className="mt-8 arch-frame arch-frame-accent rounded-xl p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-[var(--verdict-escalate-text)]">
            <ShieldWarning size={16} weight="regular" />
            <span>Recorded attack walkthrough</span>
          </div>
          <h3 className="mt-2 text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            What happens when a Telegram scam hits your agent?
          </h3>
          <p className="mt-2 text-sm text-[var(--text-secondary)] leading-relaxed">
            Walk through the recorded BONK look-alike injection sequence: schema rejection of
            injected overrides, canonical mint mismatch, $1,358 pool block, and recovery to
            canonical BONK.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onReplayAttack}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[var(--accent-neon)] hover:bg-[var(--accent-emerald-hover)] text-[var(--text-on-accent)] text-sm font-semibold whitespace-nowrap cursor-pointer"
          >
            <span>Replay the 5-step attack</span>
            <ArrowRight size={15} weight="bold" />
          </button>

          <button
            type="button"
            onClick={onOpenPoolScout}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[var(--bg-interactive)] hover:bg-[var(--bg-interactive-hover)] border border-[var(--border-strong)] text-[var(--text-primary)] text-sm font-medium whitespace-nowrap cursor-pointer"
          >
            <Binoculars size={15} weight="regular" className="text-[var(--accent-neon)]" />
            <span>Open Live Pool Scout</span>
          </button>
        </div>
      </div>
    </section>
  );
}
