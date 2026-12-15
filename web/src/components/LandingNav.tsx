import { useState } from "react";
import { PixelIcon } from "./PixelIcon";

export function FirewallLogo({ compact = false }: { compact?: boolean }) {
  return (
    <a className="fw-brand" href="#top" aria-label="Agent Trade Firewall home">
      <span className="fw-brand-mark" aria-hidden="true">
        <PixelIcon name="shield" size={20} />
      </span>
      <span className="fw-brand-wordmark">
        <span className="fw-brand-title">FIREWALL</span>
        {!compact && <span className="fw-brand-sub">AGENT TRADE</span>}
      </span>
    </a>
  );
}

export function LandingNav({ onOpenWorkbench }: { onOpenWorkbench: () => void }) {
  const [open, setOpen] = useState(false);

  return (
    <header
      className="fw-header"
      onKeyDown={(e) => {
        if (e.key === "Escape") setOpen(false);
      }}
    >
      <FirewallLogo />
      <nav aria-label="Primary" id="fw-nav" data-open={open} onClick={() => setOpen(false)}>
        <a href="#how-it-works">How it works</a>
        <a href="#playbooks-inline">Playbooks</a>
        <a href="#agent-firewall">Evidence</a>
        <a href="#agent-guide">Agent guide</a>
      </nav>
      <button type="button" className="fw-pill fw-nav-cta" onClick={onOpenWorkbench}>
        Open Workbench <PixelIcon name="upRight" size={15} />
      </button>
      <button
        type="button"
        className="fw-menu"
        aria-expanded={open}
        aria-controls="fw-nav"
        aria-label="Navigation menu"
        onClick={() => setOpen(!open)}
      >
        <PixelIcon name={open ? "close" : "menu"} size={18} />
      </button>
    </header>
  );
}
