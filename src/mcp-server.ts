import { readFileSync } from "node:fs";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createCoinGeckoPricingClient } from "./coingecko-pricing.ts";
import { createCoinGeckoClient } from "./coingecko.ts";
import { createJupiterClient } from "./jupiter.ts";
import { createFirewallMcpServer } from "./mcp.ts";
import { createOfflinePolicyLifecycle } from "./policy.ts";
import { defaultReplayFixturePath, loadReplayBundle } from "./replay.ts";

function createServer(argv: readonly string[]) {
  if (argv.length === 0) return createFirewallMcpServer(loadReplayBundle(defaultReplayFixturePath));
  if (argv.length === 2 && argv[0] === "--fixtures" && argv[1]) {
    return createFirewallMcpServer(loadReplayBundle(argv[1]));
  }
  if (argv.length === 3 && argv[0] === "--live" && argv[1] === "--policy" && argv[2]) {
    const clock = () => new Date();
    const coinGecko = createCoinGeckoClient({ clock });
    const lifecycle = createOfflinePolicyLifecycle();
    const rawPolicy = readFileSync(argv[2], "utf8");
    let policyDocument: unknown;
    try {
      policyDocument = JSON.parse(rawPolicy);
    } catch {
      throw new TypeError("Expected a JSON Draft Policy for --policy.");
    }
    const policy = lifecycle.approve(lifecycle.review(policyDocument));
    const takerPublicKey = process.env.JUPITER_TAKER_PUBLIC_KEY;
    const market = takerPublicKey ? {
      jupiter: createJupiterClient({ takerPublicKey, clock }),
      pricing: createCoinGeckoPricingClient({ clock }),
    } : undefined;
    return createFirewallMcpServer({ mode: "live", policy, clients: { coinGecko, clock, market } });
  }
  throw new Error("Usage: node src/mcp-server.ts [--fixtures <path> | --live --policy <path>]");
}

async function main(): Promise<void> {
  const server = createServer(process.argv.slice(2));
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`agent-trade-firewall MCP server error: ${message}\n`);
  process.exitCode = 1;
});
