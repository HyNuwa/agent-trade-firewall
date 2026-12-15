import { useState } from "react";
import { PixelIcon } from "./PixelIcon";

export function MakoLogo() {
  return (
    <a className="mk-brand" href="#top" aria-label="Mako home">
      <svg width="43" height="34" viewBox="0 0 52 40" fill="currentColor" aria-hidden="true">
        <path d="M1 35Q23 30 31 2Q17 5 1 35ZM12 35Q27 30 33 13L49 3Q40 19 51 35H12Z" />
      </svg>
      Mako
    </a>
  );
}

export function LandingNav({ onOpenWorkbench }: { onOpenWorkbench: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <header className="mk-header" onKeyDown={e => { if (e.key === "Escape") setOpen(false); }}>
      <MakoLogo />
      <nav aria-label="Primary" id="mk-nav" data-open={open} onClick={() => setOpen(false)}>
        <a href="#playbooks">Playbooks</a>
        <a href="#how-it-works">How it works</a>
        <a href="#agent-guide">Agent guide</a>
      </nav>
      <button className="mk-pill mk-glass" onClick={onOpenWorkbench}>
        Open Workbench <PixelIcon name="upRight" />
      </button>
      <button className="mk-menu mk-glass" aria-expanded={open} aria-controls="mk-nav"
        aria-label="Navigation menu" onClick={() => setOpen(!open)}>
        <PixelIcon name={open ? "close" : "menu"} />
      </button>
    </header>
  );
}
