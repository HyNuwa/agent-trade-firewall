import { useEffect, useState } from "react";
import {
  ArrowClockwise,
  ArrowSquareOut,
  Broadcast,
  Database,
  Info,
  ShieldCheck,
} from "@phosphor-icons/react";
import type { PoolScoutDex, PoolScoutResponse, PoolScoutSort, ScoutedPool } from "../types";
import { ApiError, fetchScoutPools } from "../lib/api";
import {
  formatDurationCompact,
  formatPercent,
  formatTimestamp,
  formatUsd,
  truncateAddress,
} from "../lib/format";
import { CopyButton } from "./CopyButton";
import { PoolTableSkeleton } from "./Skeleton";

const SORT_OPTIONS: ReadonlyArray<{ id: PoolScoutSort; label: string }> = [
  { id: "newest", label: "Newest" },
  { id: "volume", label: "24h Volume" },
  { id: "liquidity", label: "Liquidity" },
  { id: "transactions", label: "24h Txns" },
];

const DEX_OPTIONS: ReadonlyArray<{ id: PoolScoutDex; label: string }> = [
  { id: "all", label: "All DEXes" },
  { id: "pump-fun", label: "Pump.fun" },
  { id: "whirlpool", label: "Whirlpool" },
  { id: "raydium", label: "Raydium" },
  { id: "meteora", label: "Meteora" },
];

type PoolScoutTabProps = {
  activePolicyRevision: string;
  onCheckPoolInFirewall: (pool: ScoutedPool) => void;
};

export function PoolScoutTab({
  activePolicyRevision,
  onCheckPoolInFirewall,
}: PoolScoutTabProps) {
  const [sort, setSort] = useState<PoolScoutSort>("newest");
  const [dex, setDex] = useState<PoolScoutDex>("all");
  const [data, setData] = useState<PoolScoutResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorText, setErrorText] = useState<string | null>(null);

  async function loadPools(nextDex: PoolScoutDex, nextSort: PoolScoutSort) {
    setLoading(true);
    setErrorText(null);
    try {
      const res = await fetchScoutPools({ dex: nextDex, sort: nextSort, limit: 15 });
      setData(res);
    } catch (err) {
      setErrorText(err instanceof ApiError ? err.message : "Failed to load Solana pools.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadPools(dex, sort);
  }, [dex, sort]);

  return (
    <div className="space-y-5">
      {/* Header & Filter Bar */}
      <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
              Solana Pool Scout
            </h1>
            <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
              Inspect recently created and active Solana pools from CoinGecko Pro Megafilter, then evaluate any Mint against{" "}
              <span className="font-mono text-xs text-[var(--text-primary)]">{activePolicyRevision}</span>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {data ? (
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-mono border ${
                  data.provenance === "live"
                    ? "bg-[var(--accent-emerald-surface)] border-[var(--accent-emerald-border)] text-[var(--accent-emerald)]"
                    : "bg-[var(--provenance-recorded-surface)] border-[var(--provenance-recorded-border)] text-[var(--provenance-recorded-text)]"
                }`}
              >
                {data.provenance === "live" ? (
                  <Broadcast size={13} weight="regular" />
                ) : (
                  <Database size={13} weight="regular" />
                )}
                <span>{data.provenance === "live" ? "LIVE" : "RECORDED"}</span>
              </span>
            ) : null}

            <button
              type="button"
              disabled={loading}
              onClick={() => void loadPools(dex, sort)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-[var(--bg-interactive)] hover:bg-[var(--bg-interactive-hover)] disabled:opacity-50 text-[var(--text-primary)] border border-[var(--border-subtle)] whitespace-nowrap transition-[background-color,transform] duration-150 active:scale-[0.98] cursor-pointer"
            >
              <ArrowClockwise size={14} weight="regular" className={loading ? "animate-spin" : ""} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pt-2 border-t border-[var(--border-divider)]">
          {/* DEX Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by DEX">
            {DEX_OPTIONS.map((option) => {
              const active = dex === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setDex(option.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.98] cursor-pointer border ${
                    active
                      ? "bg-[var(--accent-emerald-surface)] border-[var(--accent-emerald-border)] text-[var(--accent-emerald)]"
                      : "bg-[var(--bg-canvas)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          {/* Sort Selector */}
          <div className="flex items-center gap-2">
            <label htmlFor="pool-sort-select" className="text-xs text-[var(--text-secondary)] whitespace-nowrap">
              Sort by
            </label>
            <select
              id="pool-sort-select"
              value={sort}
              onChange={(e) => setSort(e.target.value as PoolScoutSort)}
              className="rounded-md bg-[var(--bg-code)] border border-[var(--border-subtle)] focus:border-[var(--accent-emerald)] px-3 py-1.5 text-xs text-[var(--text-primary)] cursor-pointer"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {data?.fallbackReason ? (
          <div className="rounded-md border border-[var(--border-strong)] bg-[var(--bg-canvas)]/70 px-3.5 py-2.5 text-xs text-[var(--text-secondary)] flex items-start gap-2">
            <Info size={15} weight="regular" className="text-[var(--text-muted)] shrink-0 mt-0.5" />
            <span>
              {data.fallbackReason} Snapshot retrieved {formatTimestamp(data.recordedAt ?? data.retrievedAt)}.
            </span>
          </div>
        ) : null}
      </section>

      {errorText ? (
        <div
          role="alert"
          className="rounded-lg border border-[var(--verdict-block-border)] bg-[var(--verdict-block-surface)] px-4 py-3 text-xs text-[var(--verdict-block-text)]"
        >
          {errorText}
        </div>
      ) : null}

      {/* Pools Table */}
      {loading ? (
        <PoolTableSkeleton />
      ) : data && data.pools.length > 0 ? (
        <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
          <div className="overflow-x-auto scroll-slim">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 text-[var(--text-muted)]">
                  <th className="py-3 px-4 font-medium">Pair / Token</th>
                  <th className="py-3 px-4 font-medium">DEX</th>
                  <th className="py-3 px-4 font-medium text-right">Pool Age</th>
                  <th className="py-3 px-4 font-medium text-right">Liquidity</th>
                  <th className="py-3 px-4 font-medium text-right">24h Volume</th>
                  <th className="py-3 px-4 font-medium text-right">24h Change</th>
                  <th className="py-3 px-4 font-medium">Base Mint</th>
                  <th className="py-3 px-4 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-divider)]">
                {data.pools.map((pool) => {
                  const pct = pool.priceChange24hPct;
                  const pctColor =
                    pct === null
                      ? "text-[var(--text-muted)]"
                      : pct > 0
                        ? "text-[var(--accent-emerald)]"
                        : pct < 0
                          ? "text-[var(--verdict-block-text)]"
                          : "text-[var(--text-secondary)]";
                  return (
                    <tr
                      key={pool.poolAddress}
                      className="hover:bg-[var(--bg-interactive)]/45 transition-colors duration-150"
                    >
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-medium text-[var(--text-primary)]">{pool.poolName}</div>
                        <div className="text-[11px] font-mono text-[var(--text-muted)]">
                          {pool.baseSymbol} / {pool.quoteSymbol}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[11px] text-[var(--text-secondary)]">
                          {pool.dexName}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[var(--text-secondary)] whitespace-nowrap">
                        {formatDurationCompact(pool.ageMs)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[var(--text-primary)] whitespace-nowrap">
                        {formatUsd(pool.reserveUsd, true)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[var(--text-secondary)] whitespace-nowrap">
                        {formatUsd(pool.volume24hUsd, true)}
                      </td>
                      <td className={`py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap ${pctColor}`}>
                        {formatPercent(pool.priceChange24hPct)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[11px] text-[var(--text-secondary)]">
                          <span>{truncateAddress(pool.baseMint, 5, 4)}</span>
                          <CopyButton
                            text={pool.baseMint}
                            label=""
                            variant="subtle"
                            ariaLabel={`Copy ${pool.baseSymbol} mint`}
                          />
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onCheckPoolInFirewall(pool)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-[var(--accent-emerald-surface)] hover:bg-[var(--accent-emerald)]/20 text-[var(--accent-emerald)] border border-[var(--accent-emerald-border)] whitespace-nowrap transition-[background-color,transform] duration-150 active:scale-[0.98] cursor-pointer"
                        >
                          <ShieldCheck size={14} weight="regular" />
                          <span>Check in Firewall</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-3 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]/50 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
            <a
              href="https://www.coingecko.com/en/api/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150"
            >
              <span>Powered by CoinGecko API</span>
              <ArrowSquareOut size={12} weight="regular" />
            </a>
            <span className="font-mono tabular-nums">
              Showing {data.pools.length} pools | Retrieved {formatTimestamp(data.retrievedAt)}
            </span>
          </div>
        </section>
      ) : (
        <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center">
          <p className="text-sm text-[var(--text-secondary)]">
            No Solana pools matched the selected DEX filter. Try switching back to All DEXes.
          </p>
        </section>
      )}
    </div>
  );
}
