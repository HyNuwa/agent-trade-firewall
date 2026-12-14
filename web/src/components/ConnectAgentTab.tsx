import { useState } from "react";
import {
  ArrowSquareOut,
  CheckCircle,
  PlugsConnected,
  ShieldSlash,
  TerminalWindow,
} from "@phosphor-icons/react";
import { ApiError, pingHttpMcpToolsList } from "../lib/api";
import { CopyButton } from "./CopyButton";

type ClientTabId = "claude" | "antigravity" | "codex" | "http" | "agent-kit";

type ClientSnippet = {
  id: ClientTabId;
  label: string;
  fileHint: string;
  description: string;
  getCode: (origin: string) => string;
};

const CLIENT_SNIPPETS: readonly ClientSnippet[] = [
  {
    id: "claude",
    label: "Claude Code",
    fileHint: ".mcp.json",
    description:
      "Add to your project root .mcp.json to expose the deterministic pre-signing evaluate tool over stdio MCP.",
    getCode: () =>
      JSON.stringify(
        {
          mcpServers: {
            "agent-trade-firewall": {
              command: "node",
              args: [
                "--env-file-if-exists=.env",
                "src/mcp-server.ts",
                "--recorded",
              ],
            },
          },
        },
        null,
        2,
      ),
  },
  {
    id: "antigravity",
    label: "Antigravity CLI",
    fileHint: "~/.gemini/config/mcp_config.json",
    description:
      "Configure Agent Trade Firewall inside Antigravity CLI. Switch --recorded to --live when API_COINGECKO and JUPITER_TAKER_PUBLIC_KEY are set.",
    getCode: () =>
      JSON.stringify(
        {
          mcpServers: {
            "agent-trade-firewall": {
              command: "node",
              args: [
                "--env-file-if-exists=.env",
                "src/mcp-server.ts",
                "--live",
              ],
            },
          },
        },
        null,
        2,
      ),
  },
  {
    id: "codex",
    label: "Codex CLI / Cursor",
    fileHint: "stdio MCP command",
    description:
      "Run the local read-only stdio MCP server with an exported Approved Policy JSON from Policy Studio.",
    getCode: () => `# Run with recorded CoinGecko Pro evidence (zero keys required)
node src/mcp-server.ts --recorded

# Run live against CoinGecko Pro + Jupiter V2 with your Approved Policy
node --env-file-if-exists=.env src/mcp-server.ts --live --policy my-approved-policy.json`,
  },
  {
    id: "http",
    label: "Remote HTTP MCP",
    fileHint: "POST /mcp (Streamable HTTP)",
    description:
      "Call the hosted read-only Streamable HTTP MCP endpoint directly via JSON-RPC 2.0 (tools/list and tools/call).",
    getCode: (origin) => `curl -sS -X POST "${origin}/mcp" \\
  -H "Content-Type: application/json" \\
  -d '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "tools/call",
    "params": {
      "name": "evaluate",
      "arguments": {
        "network": "solana",
        "walletRef": "read-only-solana-demo",
        "inputMint": "So11111111111111111111111111111111111111112",
        "outputMint": "CK6JS9WUaqo1UTotacuuXB4y3X4QGoHUWktMkgVGY3C6",
        "amount": { "value": "1000000", "unit": "atomic" },
        "outputAsset": { "coinGeckoId": "bonk" }
      }
    }
  }'`,
  },
  {
    id: "agent-kit",
    label: "Solana Agent Kit",
    fileHint: "createFirewallPlugin / firewall_trade",
    description:
      "Wrap Solana Agent Kit trade execution with the deterministic pre-signing plugin. Unsigned trades failing policy never reach your signer.",
    getCode: () => `import { createFirewallPlugin } from "./src/solana-agent-kit.ts";

const firewallPlugin = createFirewallPlugin({
  mode: "live", // or "recorded"
  policy: approvedPolicy,
  onAllow: async ({ decision, candidate }) => {
    // Only reached when every deterministic rule passes
    console.log("Allowed:", decision.decisionRef, candidate);
  },
});

// Register plugin with SolanaAgentKit -> exposes action "firewall_trade"`,
  },
];

export function ConnectAgentTab() {
  const origin = typeof window !== "undefined" ? window.location.origin : "http://127.0.0.1:4173";
  const setupLine = `Set up Agent Trade Firewall using ${origin}/SKILL.md`;

  const [selectedClient, setSelectedClient] = useState<ClientTabId>("claude");
  const [pingLoading, setPingLoading] = useState(false);
  const [pingResult, setPingResult] = useState<{
    ok: boolean;
    latencyMs: number;
    payload: unknown;
    error?: string;
  } | null>(null);

  const activeSnippet = CLIENT_SNIPPETS.find((s) => s.id === selectedClient) ?? CLIENT_SNIPPETS[0];
  const activeCode = activeSnippet.getCode(origin);

  async function handlePingMcp() {
    setPingLoading(true);
    const started = performance.now();
    try {
      const payload = await pingHttpMcpToolsList();
      const latencyMs = Math.round(performance.now() - started);
      setPingResult({ ok: true, latencyMs, payload });
    } catch (err) {
      const latencyMs = Math.round(performance.now() - started);
      setPingResult({
        ok: false,
        latencyMs,
        payload: null,
        error: err instanceof ApiError ? `${err.code}: ${err.message}` : "Failed to reach /mcp endpoint.",
      });
    } finally {
      setPingLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Top 1-Line Agent Discovery Card */}
      <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
              Connect Your AI Agent
            </h1>
            <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
              Drop deterministic pre-signing enforcement into any MCP client, coding agent, or Solana Agent Kit workflow.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono bg-[var(--accent-emerald-surface)] border border-[var(--accent-emerald-border)] text-[var(--accent-emerald)] w-fit shrink-0">
            <PlugsConnected size={14} weight="regular" />
            <span>Read-only MCP</span>
          </span>
        </div>

        {/* 1-Line Setup Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pl-3.5 pr-2 py-2 rounded-md bg-[var(--bg-code)] border border-[var(--border-subtle)]">
          <div className="flex items-center gap-2 min-w-0">
            <TerminalWindow size={16} weight="regular" className="text-[var(--accent-emerald)] shrink-0" />
            <code className="font-mono text-xs text-[var(--text-primary)] break-all">
              {setupLine}
            </code>
          </div>
          <CopyButton text={setupLine} label="Copy setup prompt" size="sm" variant="accent" />
        </div>

        {/* Machine-Readable Discovery Links */}
        <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
          <a
            href="/SKILL.md"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[var(--bg-interactive)] hover:bg-[var(--bg-interactive-hover)] text-[var(--text-primary)] border border-[var(--border-subtle)] font-mono transition-[background-color] duration-150"
          >
            <span>/SKILL.md</span>
            <ArrowSquareOut size={13} weight="regular" className="text-[var(--accent-emerald)]" />
          </a>

          <a
            href="/llms.txt"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[var(--bg-interactive)] hover:bg-[var(--bg-interactive-hover)] text-[var(--text-primary)] border border-[var(--border-subtle)] font-mono transition-[background-color] duration-150"
          >
            <span>/llms.txt</span>
            <ArrowSquareOut size={13} weight="regular" className="text-[var(--accent-emerald)]" />
          </a>

          <a
            href="/.well-known/firewall-attestation.json"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[var(--bg-interactive)] hover:bg-[var(--bg-interactive-hover)] text-[var(--text-primary)] border border-[var(--border-subtle)] font-mono transition-[background-color] duration-150"
          >
            <span>/.well-known/firewall-attestation.json</span>
            <ArrowSquareOut size={13} weight="regular" className="text-[var(--accent-emerald)]" />
          </a>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Tabbed Client Snippets */}
        <section className="lg:col-span-7 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
          <div
            role="tablist"
            aria-label="Agent client configuration"
            className="px-4 pt-3 border-b border-[var(--border-subtle)] flex items-center gap-1 overflow-x-auto scroll-slim"
          >
            {CLIENT_SNIPPETS.map((snippet) => {
              const active = snippet.id === selectedClient;
              return (
                <button
                  key={snippet.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedClient(snippet.id)}
                  className={`px-3 py-2 text-xs font-medium whitespace-nowrap border-b-2 transition-[color,border-color] duration-150 cursor-pointer ${
                    active
                      ? "border-[var(--accent-emerald)] text-[var(--text-primary)]"
                      : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {snippet.label}
                </button>
              );
            })}
          </div>

          <div className="p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <span className="font-mono text-xs text-[var(--accent-emerald)]">
                  {activeSnippet.fileHint}
                </span>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed max-w-[60ch]">
                  {activeSnippet.description}
                </p>
              </div>
              <CopyButton text={activeCode} label="Copy snippet" size="sm" variant="default" />
            </div>

            <pre className="font-mono text-xs text-[var(--text-primary)] bg-[var(--bg-code)] border border-[var(--border-subtle)] rounded-md p-4 overflow-x-auto leading-relaxed">
              {activeCode}
            </pre>
          </div>
        </section>

        {/* Right: Live HTTP /mcp Ping Tester */}
        <section className="lg:col-span-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-divider)]">
          <div className="p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Live Streamable HTTP MCP test
              </h2>
              <span className="font-mono text-[11px] text-[var(--text-muted)]">POST /mcp</span>
            </div>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Send a live JSON-RPC 2.0 <code className="font-mono text-[var(--text-primary)]">tools/list</code> request directly to this server's read-only MCP endpoint.
            </p>
            <button
              type="button"
              disabled={pingLoading}
              onClick={() => void handlePingMcp()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-md text-xs font-semibold bg-[var(--accent-emerald)] hover:bg-[var(--accent-emerald-hover)] disabled:opacity-45 text-[var(--text-on-accent)] whitespace-nowrap transition-[background-color,transform] duration-150 active:scale-[0.98] cursor-pointer"
            >
              <PlugsConnected size={15} weight="bold" />
              <span>{pingLoading ? "Sending tools/list..." : "Test HTTP /mcp Ping"}</span>
            </button>
          </div>

          <div className="p-5 space-y-3">
            {pingResult ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-mono border ${
                      pingResult.ok
                        ? "bg-[var(--accent-emerald-surface)] border-[var(--accent-emerald-border)] text-[var(--accent-emerald)]"
                        : "bg-[var(--verdict-block-surface)] border-[var(--verdict-block-border)] text-[var(--verdict-block-text)]"
                    }`}
                  >
                    {pingResult.ok ? (
                      <CheckCircle size={13} weight="regular" />
                    ) : (
                      <ShieldSlash size={13} weight="regular" />
                    )}
                    <span>{pingResult.ok ? "200 OK" : "ERROR"}</span>
                  </span>
                  <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
                    {pingResult.latencyMs} ms
                  </span>
                </div>

                {pingResult.error ? (
                  <p className="text-xs font-mono text-[var(--verdict-block-text)] bg-[var(--verdict-block-surface)] border border-[var(--verdict-block-border)] rounded-md p-3">
                    {pingResult.error}
                  </p>
                ) : (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-[var(--text-secondary)]">Live JSON-RPC response</span>
                      <CopyButton
                        text={JSON.stringify(pingResult.payload, null, 2)}
                        label="Copy"
                        size="sm"
                      />
                    </div>
                    <pre className="font-mono text-[11px] text-[var(--text-secondary)] bg-[var(--bg-code)] border border-[var(--border-subtle)] rounded-md p-3 overflow-x-auto max-h-80 leading-relaxed">
                      {JSON.stringify(pingResult.payload, null, 2)}
                    </pre>
                  </div>
                )}
              </>
            ) : (
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                Click "Test HTTP /mcp Ping" to inspect the live MCP tool schema advertised by this server.
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
