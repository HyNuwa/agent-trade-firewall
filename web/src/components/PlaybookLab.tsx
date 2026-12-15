import { useEffect, useRef, useState } from "react";
import type { PlaybookCatalogItem, PlaybookRunResponse } from "../types";
import { labEntries, replay, type LabEntry } from "../lib/workflows";
import { CopyButton } from "./CopyButton";
import { PixelIcon } from "./PixelIcon";
import "./playbook-lab.css";

const filters = ["All", "Tool", "Workflow"] as const;
const number = (n: number) => String(n).padStart(2, "0");

export function PlaybookLab({ playbooks }: { playbooks: PlaybookCatalogItem[] }) {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<typeof filters[number]>("All");
  const [selection, setSelection] = useState<string | null>(null);
  const catalog = new Map(playbooks.map((item) => [item.toolName, item]));
  const indexed = labEntries.map((entry, i) => {
    const tools = entry.steps.map((step) => step.playbookId);
    const sources = [...new Set(tools.flatMap((tool) => catalog.get(tool)?.sources ?? []))];
    const terms = [entry.title, entry.description, ...tools, ...sources, catalog.get(entry.id)?.name].join(" ");
    return { entry, index: number(i + 1), terms, sources };
  });
  const matches = indexed.filter(({ terms }) =>
    terms.toLowerCase().replaceAll("_", " ").includes(query.trim().toLowerCase().replaceAll("_", " ")));
  const visible = matches.filter(({ entry }) => kind === "All" || entry.kind === kind);

  return (
    <main className="mako-lab">
      <nav aria-label="Agent Trade Firewall">
        <a href="#" className="lab-wordmark" aria-label="Agent Trade Firewall home">
          <PixelIcon name="shield" size={20} /> Firewall
        </a>
        <a href="#workbench" className="lab-pill">Open Workbench <PixelIcon name="upRight" /></a>
      </nav>
      <header>
        <h1>Playbooks<sup>{labEntries.length}</sup></h1>
        <p>Explore Solana decisions with recorded data. Try a single tool or follow a workflow, step by step. No wallet required.</p>
      </header>
      <section aria-label="Playbook library">
        <div className="lab-controls">
          <label>
            <PixelIcon name="search" size={18} />
            <input type="search" placeholder="Search checks, tools or sources" aria-label="Search playbooks"
              value={query} onChange={(e) => { setQuery(e.target.value); setSelection(null); }} />
          </label>
          <div role="group" aria-label="Playbook type">
            {filters.map((filter) => (
              <button key={filter} type="button" aria-pressed={kind === filter}
                onClick={() => { setKind(filter); setSelection(null); }}>
                {filter === "All" ? filter : filter + "s"} <span>{matches.filter(({ entry }) => filter === "All" || filter === entry.kind).length}</span>
              </button>
            ))}
          </div>
        </div>
        {visible.length === 0 && <div className="lab-empty">
          <p role="status">No playbooks match these filters.</p>
          <button className="lab-pill" onClick={() => { setQuery(""); setKind("All"); }}>Clear filters</button>
        </div>}
        {visible.map(({ entry, index, sources }) => {
          const open = selection === entry.id;
          return (
            <article key={entry.id}>
              <h2>
                <button className="lab-item" aria-expanded={open} aria-controls={open ? entry.id : undefined}
                  onClick={(event) => {
                    setSelection(open ? null : entry.id);
                    const target = event.currentTarget;
                    if (!open) requestAnimationFrame(() => target.scrollIntoView({ block: "nearest" }));
                  }}>
                  <span>{index}</span>
                  <strong>{entry.title}</strong>
                  <small>{entry.kind === "Workflow" ? entry.steps.length + " steps" : "Tool"}</small>
                  <PixelIcon name={open ? "close" : "arrow"} size={18} />
                </button>
              </h2>
              {open && <RunPanel entry={entry} sources={sources} />}
            </article>
          );
        })}
      </section>
      <footer>
        <a href="https://www.coingecko.com/en/api/" target="_blank" rel="noreferrer">
          Data provided by CoinGecko
        </a>
        <a href="#">Back to Overview <PixelIcon name="upRight" /></a>
      </footer>
    </main>
  );
}

function RunPanel({ entry, sources }: { entry: LabEntry; sources: string[] }) {
  const [results, setResults] = useState<PlaybookRunResponse[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);

  async function run() {
    if (busy) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setResults([]);
    setError("");
    try {
      await replay(entry, controller.signal, setResults);
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Could not complete this replay.");
    } finally {
      setBusy(false);
    }
  }

  const prompt = `Use ${entry.steps.map((step) => step.playbookId).join(" then ")}. ${entry.description} Use recorded evidence only. Identify any missing evidence and do not sign anything.\n${JSON.stringify(entry.steps, null, 2)}`;

  return (
    <div id={entry.id} className="lab-panel">
      <div>
        <p>{entry.description}</p>
        {sources.length > 0 && <small>{sources.join("  /  ")}</small>}
        <button type="button" className="lab-pill" disabled={busy} onClick={run}>
          <PixelIcon name="play" /> {busy ? "Running…" : error ? "Retry replay" : results.length ? "Run again" : "Run replay"}
        </button>
        <p role="status">{busy ? `Step ${Math.min(results.length + 1, entry.steps.length)} of ${entry.steps.length}`
          : error ? "Replay stopped" : results.length ? "Replay complete" : "Recorded mode"}</p>
        {error && <p role="alert">{error}</p>}
        <details>
          <summary>Agent prompt · example only</summary>
          <p>The replay runs tools directly. No AI model reads this example.</p>
          <pre>{prompt}</pre>
          <CopyButton text={prompt} label="Copy prompt" />
        </details>
      </div>
      <ol aria-label="Replay steps">
        {entry.steps.map((step, index) => (
          <li key={index}>
            <h3>{number(index + 1)} / {step.playbookId}</h3>
            <details>
              <summary>Input</summary>
              <pre>{JSON.stringify(step.args, null, 2)}</pre>
            </details>
            {results[index] && <Evidence result={results[index]} />}
          </li>
        ))}
      </ol>
    </div>
  );
}

function Evidence({ result }: { result: PlaybookRunResponse }) {
  return (
    <div className="lab-evidence">
      <small>{result.provenance} {result.verdict && " / " + result.verdict} {result.riskLevel && " / Risk: " + result.riskLevel}</small>
      <p>{result.summary}</p>
      {!!result.signals?.length && <details>
        <summary>Signals ({result.signals.length})</summary>
        {result.signals.map((signal, i) => <p key={i}><b>{signal.label} · {signal.status}</b><br />{signal.detail}</p>)}
      </details>}
      <details>
        <summary>{result.receipt ? "JSON & receipt" : "Full JSON"}</summary>
        <pre>{JSON.stringify(result, null, 2)}</pre>
      </details>
    </div>
  );
}
