import { useState } from "react";

export function MakoWordmark() {
  return (
    <a className="ed-wordmark" href="#top" aria-label="Mako home">
      <img
        src="/mako/logos/mako.webp"
        alt=""
        aria-hidden="true"
        className="ed-wordmark-logo"
        loading="eager"
        decoding="sync"
      />
      <span>MAKO</span>
    </a>
  );
}

export function LandingNav({ onOpenWorkbench }: { onOpenWorkbench: () => void }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="cl-masthead-shell">
      {/* Electric Cobalt Control Strip (Mockup 1) */}
      <div className="cl-top-strip" aria-hidden="true">
        <span className="cl-top-strip-chevrons">&gt;&gt;&gt;&gt;&gt;&gt;&gt;</span>
        <span className="cl-top-strip-serial">2149821-883</span>
        <span className="cl-top-strip-spacer" />
      </div>

      <header
        className="ed-header"
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
        }}
      >
        <div className="ed-header-inner">
          {/* Left Nav Links */}
          <nav
            className="ed-nav-left"
            aria-label="Primary"
            id="ed-primary-nav"
            data-open={open}
            onClick={() => setOpen(false)}
          >
            <a className="ed-nav-link" href="#how-it-works">
              How it works
            </a>
            <a className="ed-nav-link" href="#playbooks-inline">
              Playbooks
            </a>
            <a className="ed-nav-link" href="#agent-firewall">
              Evidence
            </a>
            <a className="ed-nav-link ed-nav-mobile-only" href="#agent-guide">
              Agent guide
            </a>
          </nav>

          {/* Center Architectural Wordmark */}
          <div className="ed-header-center">
            <MakoWordmark />
          </div>

          {/* Right Nav Group */}
          <div className="ed-nav-right">
            <a className="ed-nav-link ed-nav-desktop-only" href="#agent-guide">
              Agent guide
            </a>
            <button type="button" className="ed-nav-workbench" onClick={onOpenWorkbench}>
              <span>Open Workbench</span>
              <span className="ed-arrow-glyph" aria-hidden="true">
                ↗
              </span>
            </button>
            <button
              type="button"
              className="ed-menu-toggle"
              aria-expanded={open}
              aria-controls="ed-primary-nav"
              aria-label="Toggle navigation menu"
              onClick={() => setOpen(!open)}
            >
              <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
                {open ? (
                  <path
                    d="M4.5 4.5L13.5 13.5M13.5 4.5L4.5 13.5"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                  />
                ) : (
                  <path
                    d="M3 5.5H15M3 9H15M3 12.5H15"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                  />
                )}
              </svg>
            </button>
          </div>
        </div>
      </header>
    </div>
  );
}
