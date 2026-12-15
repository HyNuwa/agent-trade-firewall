import { ArrowUpRight, ShieldCheck } from "@phosphor-icons/react";
import type { WorkspaceTab } from "../types";

type LandingNavProps = {
  onOpenWorkbench: (tab?: WorkspaceTab) => void;
  onJumpToSection: (sectionId: string) => void;
};

const NAV_LINKS: ReadonlyArray<{ id: string; label: string }> = [
  { id: "playbooks", label: "Playbooks" },
  { id: "how-it-works", label: "How it works" },
  { id: "agent-guide", label: "Agent Guide" },
];

export function LandingNav({ onOpenWorkbench, onJumpToSection }: LandingNavProps) {
  return (
    <header className="sticky top-4 z-40 px-4 sm:px-6 pointer-events-none">
      <div className="max-w-[1280px] mx-auto flex justify-center">
        <nav
          aria-label="Primary navigation"
          className="pointer-events-auto inline-flex items-center justify-between gap-2 sm:gap-5 px-2.5 sm:px-3.5 py-2 rounded-full border border-[var(--border-strong)] bg-[var(--bg-nav-pill)] backdrop-blur-md shadow-[var(--shadow-nav)] max-w-full"
        >
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: "smooth" });
              if (window.location.hash) {
                window.history.replaceState(null, "", window.location.pathname);
              }
            }}
            className="tactile-btn inline-flex items-center gap-2 pl-1 pr-2 py-1 rounded-full shrink-0"
          >
            <span className="flex items-center justify-center w-7 h-7 rounded-full bg-[var(--accent-emerald-surface)] border border-[var(--accent-emerald-border)] text-[var(--accent-neon)]">
              <ShieldCheck size={16} weight="regular" />
            </span>
            <span className="font-semibold text-sm tracking-tight text-[var(--text-primary)] whitespace-nowrap">
              Agent Trade Firewall
            </span>
          </a>

          <div className="hidden md:flex items-center gap-1">
            {NAV_LINKS.map((link) => (
              <a
                key={link.id}
                href={`#${link.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  onJumpToSection(link.id);
                }}
                className="tactile-btn px-3 py-1.5 rounded-full text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-interactive)] whitespace-nowrap"
              >
                {link.label}
              </a>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onOpenWorkbench("firewall")}
            className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-1.5 rounded-full bg-[var(--accent-neon)] hover:bg-[var(--accent-emerald-hover)] text-[var(--text-on-accent)] text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Open Workbench</span>
            <ArrowUpRight size={15} weight="bold" />
          </button>
        </nav>
      </div>
    </header>
  );
}
