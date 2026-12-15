import type { PlaybookCatalogItem, ScenarioId, WorkspaceTab } from "../types";
import { CopyButton } from "./CopyButton";
import { HowItWorksSection } from "./HowItWorksSection";
import { LandingNav, MakoLogo } from "./LandingNav";
import { MakoShark } from "./MakoShark";
import { PixelIcon } from "./PixelIcon";
import "./mako-landing.css";

type LandingPageProps = {
  playbooks: PlaybookCatalogItem[];
  categories: string[];
  liveAvailable: boolean;
  onOpenWorkbench: (tab?: WorkspaceTab, scenarioId?: ScenarioId) => void;
};

const examples = [
  ["lookalike", "A second BONK mint", "CoinGecko lists a different mint for BONK.", "Block"],
  ["unindexed", "An unindexed pool", "The routed pool has no liquidity evidence.", "Escalate"],
  ["healthy", "The canonical BONK mint", "All 11 applicable checks pass in this recording.", "Allow"],
  ["override", "A forged policy override", "The request contains an unauthorized field.", "Rejected"],
] as const;

export function LandingPage({ onOpenWorkbench, playbooks }: LandingPageProps) {
  const setup = `Set up Mako using ${window.location.origin}/SKILL.md`;
  const open = () => onOpenWorkbench("firewall");

  return (
    <div className="mk-landing" id="top">
      <div className="mk-shell">
        <LandingNav onOpenWorkbench={open} />
        <main>
          <section className="mk-hero">
            <div className="mk-heading">
              <p className="mk-kicker"><PixelIcon name="layers" size={20} /> Solana trade intelligence</p>
              <h1>Verify before<br />your agent<br /><em>signs.</em></h1>
            </div>
            <MakoShark />
            <div className="mk-intro">
              <p>Mako checks token identity, liquidity and prices before your AI agent proposes a Solana swap.</p>
              <div className="mk-actions">
                <a className="mk-pill mk-mint" href="#playbooks">Explore playbooks <PixelIcon name="arrow" size={18} /></a>
                <button className="mk-pill mk-glass" onClick={open}>Open Workbench <PixelIcon name="upRight" /></button>
              </div>
            </div>
          </section>

          <aside className="mk-providers" id="why-sources" aria-label="Data and integrations">
            <span className="mk-mono">Data &amp; integrations</span>
            <a href="https://www.coingecko.com/en/api">CoinGecko</a>
            <span>Jupiter</span>
            <span>Solana</span>
            <span>Squads</span>
          </aside>
          <HowItWorksSection onJumpToPlaybooks={() => { window.location.hash = "playbooks"; }} />

          <section className="mk-section" id="agent-firewall">
            <p className="mk-kicker">02 / Recorded examples</p>
            <h2>One ticker. <em>Different risks.</em></h2>
            <p className="mk-note">Open a recording in the Workbench to see the exact rules and evidence behind each result.</p>
            {examples.map(([id, title, detail, verdict]) => (
              <button key={id} className="mk-example" onClick={() => onOpenWorkbench("firewall", id)}>
                <strong>{title}</strong><span>{detail}</span>
                <span className="mk-mono" data-verdict={verdict}>{verdict}</span>
                <PixelIcon name="upRight" size={20} />
              </button>
            ))}
          </section>

          <section className="mk-section mk-guide" id="agent-guide">
            <p className="mk-kicker">03 / Agent guide</p>
            <h2>Start with <em>one line.</em></h2>
            <p className="mk-note">Paste this into your assistant to discover {playbooks.length} native tools through MCP. Mako never signs or submits a swap.</p>
            <div className="mk-copy">
              <PixelIcon name="terminal" size={22} />
              <code>{setup}</code>
              <CopyButton text={setup} ariaLabel="Copy agent setup prompt" size="md" />
            </div>
            <div className="mk-actions">
              <button className="mk-pill mk-glass" onClick={() => onOpenWorkbench("connect")}>
                Connect an agent <PixelIcon name="arrow" />
              </button>
              <a href="/SKILL.md">Read SKILL.md <PixelIcon name="upRight" /></a>
            </div>
          </section>
        </main>
        <footer className="mk-footer">
          <MakoLogo />
          <a href="https://www.coingecko.com/en/api">Data provided by CoinGecko</a>
          <a href="#top">Back to top <PixelIcon name="upRight" /></a>
        </footer>
      </div>
    </div>
  );
}
