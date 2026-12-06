import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createFirewallMcpServer } from "./mcp.ts";
import { defaultReplayFixturePath, loadReplayBundle } from "./replay.ts";

function parseFixturePath(argv: readonly string[]): string {
  if (argv.length === 0) return defaultReplayFixturePath;
  if (argv.length === 2 && argv[0] === "--fixtures" && argv[1]) {
    return argv[1];
  }
  throw new Error("Usage: node src/mcp-server.ts [--fixtures <path>]");
}

async function main(): Promise<void> {
  const fixturePath = parseFixturePath(process.argv.slice(2));
  const bundle = loadReplayBundle(fixturePath);
  const server = createFirewallMcpServer(bundle);
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`agent-trade-firewall MCP server error: ${message}\n`);
  process.exitCode = 1;
});
