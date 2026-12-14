import { ArrowSquareOut, LockKey } from "@phosphor-icons/react";

export function Footer() {
  return (
    <footer className="mt-12 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/60">
      <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4 text-xs text-[var(--text-secondary)]">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5">
          <a
            href="https://www.coingecko.com/en/api/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 font-medium text-[var(--text-primary)] hover:text-[var(--accent-emerald)] transition-colors duration-150 w-fit"
          >
            <span>Powered by CoinGecko API</span>
            <ArrowSquareOut size={13} weight="regular" />
          </a>

          <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
            <LockKey size={14} weight="regular" className="text-[var(--accent-emerald)] shrink-0" />
            <span>
              Read-only pre-signing verification. Never holds private keys or signs transactions.
            </span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-4 font-mono text-[11px] text-[var(--text-muted)]">
          <a
            href="/SKILL.md"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-[var(--text-primary)] transition-colors duration-150"
          >
            /SKILL.md
          </a>
          <a
            href="/llms.txt"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-[var(--text-primary)] transition-colors duration-150"
          >
            /llms.txt
          </a>
          <a
            href="/.well-known/firewall-attestation.json"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-[var(--text-primary)] transition-colors duration-150"
          >
            /.well-known/firewall-attestation.json
          </a>
        </div>
      </div>
    </footer>
  );
}
