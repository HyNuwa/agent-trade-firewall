import { useState } from "react";
import { PixelIcon } from "./PixelIcon";

export function MakoLogo({ inverted = false }: { inverted?: boolean }) {
  return (
    <a
      className={`nb-brand${inverted ? " nb-brand-inverted" : ""}`}
      href="#top"
      aria-label="Mako home"
    >
      <span className="nb-brand-mark" aria-hidden="true">
        <PixelIcon name="shield" size={18} />
      </span>
      <span className="nb-brand-title">MAKO</span>
    </a>
  );
}

export function LandingNav({ onOpenWorkbench }: { onOpenWorkbench: () => void }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="nb-nav-wrap">
      <header
        className="nb-header"
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
        }}
      >
        <MakoLogo />

        <nav aria-label="Primary" id="nb-nav" data-open={open} onClick={() => setOpen(false)}>
          <a href="#how-it-works">Bento Lab</a>
          <a href="#playbooks-inline">Playbooks</a>
          <a href="#agent-firewall">Evidence</a>
          <a href="#agent-guide">Integrate</a>
        </nav>

        <div className="nb-header-actions">
          <a className="nb-nav-btn nb-nav-btn-ghost" href="/SKILL.md">
            SKILL.MD
          </a>
          <button type="button" className="nb-nav-btn nb-nav-btn-acid" onClick={onOpenWorkbench}>
            OPEN WORKBENCH <PixelIcon name="upRight" size={14} />
          </button>
          <button
            type="button"
            className="nb-menu-btn"
            aria-expanded={open}
            aria-controls="nb-nav"
            aria-label="Toggle navigation menu"
            onClick={() => setOpen(!open)}
          >
            <PixelIcon name={open ? "close" : "menu"} size={18} />
          </button>
        </div>
      </header>
    </div>
  );
}
